'use strict';

const releasesMessage = document.getElementById('releases-message');
const releasesGrid = document.getElementById('releases-grid');
const players = new Set();
const playerTargets = new Map();
let activeAudio = null;
let youtubePromise = null;
let currentYouTube = null;
let releaseColumns = 3;
let previewOpen = false;

function syncPlayer(player, shouldPlay) {
    if (shouldPlay === player.shouldPlay) return;
    player.shouldPlay = shouldPlay;
    if (shouldPlay) {
        player.play();
        if (player.hovered && !player.isYouTube) setAudio(player, true);
    }
    else {
        player.pause();
        if (activeAudio === player) {
            player.mute();
            player.updateAudio(false);
            activeAudio = null;
        }
    }
}

function syncPlayers() {
    const eligible = [...players].filter(player => player.isYouTube && player.ready && player.visibleRatio > 0.5 && !document.hidden && !previewOpen);
    if (!eligible.includes(currentYouTube)) currentYouTube = eligible[0] || null;
    const shouldPlay = player => !document.hidden && !previewOpen && (player.isYouTube ? player === currentYouTube : player.visibleRatio > 0);
    for (const player of players) {
        if (player.shouldPlay && !shouldPlay(player)) syncPlayer(player, false);
    }
    for (const player of players) if (!player.shouldPlay && shouldPlay(player)) syncPlayer(player, true);
    for (const player of players) player.updatePlaybackStatus();
}

const viewportObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
        const player = playerTargets.get(entry.target);
        if (!player) continue;
        player.visibleRatio = entry.isIntersecting ? entry.intersectionRatio : 0;
    }
    syncPlayers();
}, { threshold: [0, 0.5, 0.50001, 1] }) : null;

function refreshPlayerVisibility() {
    for (const [target, player] of playerTargets) {
        const rect = target.getBoundingClientRect();
        const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
        const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
        player.visibleRatio = rect.width > 0 && rect.height > 0 ? width * height / (rect.width * rect.height) : 0;
    }
    syncPlayers();
}

function observePlayer(target, player) {
    players.add(player);
    playerTargets.set(target, player);
    if (viewportObserver) viewportObserver.observe(target);
    else requestAnimationFrame(refreshPlayerVisibility);
}

if (!viewportObserver) {
    window.addEventListener('scroll', refreshPlayerVisibility, { passive: true });
    window.addEventListener('resize', refreshPlayerVisibility);
}
document.addEventListener('visibilitychange', syncPlayers);
document.addEventListener('store-preview-change', event => {
    previewOpen = event.detail;
    syncPlayers();
});

function updateReleaseLayout() {
    const gap = parseFloat(getComputedStyle(releasesGrid).columnGap) || 0;
    const columnWidth = (releasesGrid.clientWidth - gap * (releaseColumns - 1)) / releaseColumns;
    const youtubeSpan = Math.min(releaseColumns, Math.ceil((230 + gap) / (columnWidth + gap)));
    releasesGrid.style.setProperty('--release-columns', releaseColumns);
    releasesGrid.style.setProperty('--youtube-span', Math.max(1, youtubeSpan));
    document.getElementById('release-zoom-label').textContent = `Vista 1/${releaseColumns}`;
    document.getElementById('release-zoom-in').disabled = releaseColumns === 1;
    document.getElementById('release-zoom-out').disabled = releaseColumns === 4;
}

function changeReleaseColumns(delta) {
    const focusCard = activeAudio?.card;
    releaseColumns = Math.min(4, Math.max(1, releaseColumns + delta));
    updateReleaseLayout();
    if (focusCard && !document.hidden) focusCard.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

document.getElementById('release-zoom-in').addEventListener('click', () => changeReleaseColumns(-1));
document.getElementById('release-zoom-out').addEventListener('click', () => changeReleaseColumns(1));
if ('ResizeObserver' in window) new ResizeObserver(updateReleaseLayout).observe(releasesGrid);
else window.addEventListener('resize', updateReleaseLayout);
updateReleaseLayout();

function setAudio(player, enable) {
    for (const other of players) other.mute();
    activeAudio = enable ? player : null;
    player.audioBlocked = false;
    if (enable) player.unmute();
    for (const other of players) other.updateAudio(other === activeAudio);
    if (player.shouldPlay) player.play();
}

function chooseAudio(player) {
    const enable = activeAudio !== player;
    if (enable && player.isYouTube && player.visibleRatio > 0.5) {
        currentYouTube = player;
        syncPlayers();
    }
    setAudio(player, enable);
}

function loadYouTube() {
    if (youtubePromise) return youtubePromise;
    youtubePromise = new Promise((resolve, reject) => {
        if (window.YT && window.YT.Player) return resolve(window.YT);
        const timer = setTimeout(() => reject(new Error('YouTube tardó demasiado en responder.')), 20000);
        window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); resolve(window.YT); };
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.onerror = () => { clearTimeout(timer); reject(new Error('No se pudo cargar YouTube.')); };
        document.head.append(script);
    });
    return youtubePromise;
}

function makeCard(release) {
    const card = document.createElement('article');
    card.className = 'release-card';
    const heading = document.createElement('h2');
    heading.textContent = release.name;
    card.append(heading);
    const notice = document.createElement('p');
    notice.className = 'muted';
    notice.setAttribute('role', 'status');
    if (!Store.validUrl(release.media_url)) {
        notice.textContent = 'El enlace de este estreno no es válido.';
        card.append(notice);
        return card;
    }
    if (release.media_type === 'image') {
        const image = document.createElement('img');
        image.src = release.media_url;
        image.alt = release.name;
        image.loading = 'lazy';
        image.onerror = () => { notice.textContent = 'No se pudo cargar la imagen o el GIF.'; };
        card.append(image, notice);
        return card;
    }
    const controls = document.createElement('div');
    controls.className = 'form-actions';
    const audio = document.createElement('button');
    audio.type = 'button';
    audio.className = 'action-button release-audio';
    audio.setAttribute('aria-pressed', 'false');
    controls.append(audio);
    const player = {
        card,
        visibleRatio: 0,
        isYouTube: false,
        ready: false,
        hovered: false,
        shouldPlay: false,
        audioBlocked: false,
        play() {},
        pause() {},
        mute() {},
        unmute() {},
        updatePlaybackStatus() {},
        updateAudio(enabled) {
            const label = `${enabled ? 'Silenciar' : 'Activar audio de'} ${release.name}`;
            audio.setAttribute('aria-label', label);
            audio.title = label;
            audio.setAttribute('aria-pressed', String(enabled));
            audio.innerHTML = enabled
                ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm12.5 3c0-1.77-1-3.29-2.5-4.03v8.05c1.5-.73 2.5-2.25 2.5-4.02zM13 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>'
                : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13.59 3L14 9.41 15.41 8l2.59 2.59L20.59 8 22 9.41 19.41 12 22 14.59 20.59 16 18 13.41 15.41 16 14 14.59 16.59 12z"/></svg>';
        }
    };
    player.updateAudio(false);
    audio.addEventListener('click', () => {
        if (player.isYouTube && (document.hidden || player.visibleRatio <= 0.5)) {
            notice.textContent = 'Para activar el audio, muestra más de la mitad del video.';
            return;
        }
        chooseAudio(player);
    });
    if (release.media_type === 'video') {
        const video = document.createElement('video');
        let attempt = 0;
        video.src = release.media_url;
        video.muted = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.addEventListener('timeupdate', () => {
            if (video.currentTime >= 15) video.currentTime = 0;
        });
        video.addEventListener('seeking', () => {
            if (video.currentTime > 15) video.currentTime = 0;
        });
        video.addEventListener('error', () => {
            if (activeAudio === player) {
                player.mute();
                player.updateAudio(false);
                activeAudio = null;
            }
            notice.textContent = 'No se pudo mostrar el video. Usa un enlace directo compatible o uno de YouTube.';
            audio.disabled = true;
        });
        video.addEventListener('ended', () => {
            video.currentTime = 0;
            if (player.shouldPlay) player.play();
        });
        player.mute = () => { video.muted = true; };
        player.unmute = () => { video.muted = false; };
        player.play = () => {
            if (video.error) return;
            const currentAttempt = ++attempt;
            video.play().then(() => {
                if (!player.shouldPlay) video.pause();
                else if (currentAttempt === attempt && !player.audioBlocked) notice.textContent = '';
            }).catch(error => {
                if (player.shouldPlay && currentAttempt === attempt && !video.error) {
                    if (error.name === 'NotAllowedError' && activeAudio === player) {
                        player.mute();
                        activeAudio = null;
                        player.updateAudio(false);
                        player.audioBlocked = true;
                        notice.textContent = 'El navegador bloqueó el audio automático. Pulsa el botón de audio.';
                        player.play();
                    } else {
                        notice.textContent = `No se pudo iniciar automáticamente: ${error.message}. Prueba el botón de audio.`;
                    }
                }
            });
        };
        player.pause = () => { attempt++; video.pause(); };
        card.addEventListener('pointerenter', event => {
            if (event.pointerType === 'mouse' && matchMedia('(any-hover: hover)').matches && !audio.disabled) {
                player.hovered = true;
                if (player.shouldPlay) setAudio(player, true);
            }
        });
        card.addEventListener('pointerleave', event => {
            if (event.pointerType === 'mouse') {
                player.hovered = false;
            }
        });
        card.append(video);
        observePlayer(video, player);
    } else if (release.media_type === 'youtube' && ReleaseMedia.youtubeId(release.media_url)) {
        player.isYouTube = true;
        card.classList.add('youtube-card');
        const standbyMessage = 'En espera: pulsa el audio para reproducir este video.';
        player.updatePlaybackStatus = () => {
            if (player.ready && !player.shouldPlay && player.visibleRatio > 0.5 && !document.hidden) {
                notice.textContent = standbyMessage;
            } else if (notice.textContent === standbyMessage) notice.textContent = '';
        };
        const wrapper = document.createElement('div');
        const target = document.createElement('div');
        wrapper.append(target);
        card.append(wrapper);
        audio.disabled = true;
        notice.textContent = 'Cargando vista previa de YouTube...';
        observePlayer(wrapper, player);
        loadYouTube().then(YT => {
            let timer;
            new YT.Player(target, {
                host: 'https://www.youtube-nocookie.com',
                videoId: ReleaseMedia.youtubeId(release.media_url),
                playerVars: { autoplay: 0, controls: 0, playsinline: 1, end: 15 },
                events: {
                    onReady(event) {
                        const yt = event.target;
                        yt.mute();
                        timer = window.setInterval(() => {
                            if (yt.getPlayerState() === YT.PlayerState.PLAYING && yt.getCurrentTime() >= 15) {
                                yt.seekTo(0, true);
                            }
                        }, 200);
                        player.mute = () => yt.mute();
                        player.unmute = () => yt.unMute();
                        player.play = () => {
                            if (yt.getCurrentTime() >= 15) yt.seekTo(0, true);
                            yt.playVideo();
                        };
                        player.pause = () => yt.pauseVideo();
                        audio.disabled = false;
                        notice.textContent = '';
                        player.ready = true;
                        syncPlayers();
                    },
                    onStateChange(event) {
                        if (event.data === YT.PlayerState.PLAYING && !player.shouldPlay) event.target.pauseVideo();
                        if (event.data === YT.PlayerState.ENDED && player.shouldPlay) {
                            event.target.seekTo(0, true);
                            event.target.playVideo();
                        }
                    },
                    onAutoplayBlocked() {
                        if (player.shouldPlay) notice.textContent = 'El navegador bloqueó la reproducción automática. Prueba el botón de audio.';
                    },
                    onError() {
                        clearInterval(timer);
                        player.ready = false;
                        syncPlayers();
                        notice.textContent = 'YouTube no permite mostrar este video aquí. Prueba otro enlace de YouTube.';
                        audio.disabled = true;
                    }
                }
            });
        }).catch(error => { notice.textContent = `${error.message} No se pudo mostrar la vista previa.`; });
    } else {
        notice.textContent = 'Formato incompatible. Usa un video directo o un enlace de YouTube.';
        audio.disabled = true;
    }
    card.append(controls, notice);
    return card;
}

async function loadReleases() {
    try {
        if (!Store.client) throw new Error(Store.configurationError());
        const productId = new URLSearchParams(location.search).get('producto');
        if (!productId || !/^[A-Za-z0-9_-]{1,80}$/.test(productId)) throw new Error('Selecciona un producto desde la tienda.');
        const [product, releases] = await Promise.all([
            Store.client.from('products').select('name').eq('id', productId).maybeSingle(),
            Store.client.from('product_releases').select('*').eq('product_id', productId).order('display_order', { nullsFirst: false }).order('created_at', { ascending: false }).order('id')
        ]);
        if (product.error) throw product.error;
        if (releases.error) throw releases.error;
        if (!product.data) throw new Error('El producto ya no está disponible.');
        document.getElementById('releases-title').textContent = `Estrenos de ${product.data.name}`;
        releasesGrid.replaceChildren(...releases.data.map(makeCard));
        Store.showMessage(releasesMessage, releases.data.length ? '' : 'Todavía no hay estrenos para este producto.');
    } catch (error) {
        Store.showMessage(releasesMessage, `No se pudieron cargar los estrenos: ${error.message}`, true);
    }
}

loadReleases();
