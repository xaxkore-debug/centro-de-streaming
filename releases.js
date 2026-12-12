'use strict';

const releasesMessage = document.getElementById('releases-message');
const releasesGrid = document.getElementById('releases-grid');
const players = new Set();
const playerTargets = new Map();
let activeAudio = null;
let youtubePromise = null;

function syncPlayer(player) {
    const shouldPlay = player.inViewport && !document.hidden;
    if (shouldPlay === player.shouldPlay) return;
    player.shouldPlay = shouldPlay;
    if (shouldPlay) player.play();
    else {
        player.pause();
        if (activeAudio === player) {
            player.mute();
            player.updateAudio(false);
            activeAudio = null;
        }
    }
}

const viewportObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
        const player = playerTargets.get(entry.target);
        if (!player) continue;
        player.inViewport = entry.isIntersecting && entry.intersectionRatio > 0;
        syncPlayer(player);
    }
}) : null;

function refreshPlayerVisibility() {
    for (const [target, player] of playerTargets) {
        const rect = target.getBoundingClientRect();
        player.inViewport = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
            rect.top < window.innerHeight && rect.left < window.innerWidth;
        syncPlayer(player);
    }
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
document.addEventListener('visibilitychange', () => {
    for (const player of players) syncPlayer(player);
});

function chooseAudio(player) {
    const enable = activeAudio !== player;
    for (const other of players) other.mute();
    activeAudio = enable ? player : null;
    if (enable) player.unmute();
    for (const other of players) other.updateAudio(other === activeAudio);
    if (player.shouldPlay) player.play();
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
    audio.className = 'action-button';
    audio.textContent = 'Activar audio';
    audio.setAttribute('aria-pressed', 'false');
    controls.append(audio);
    const player = {
        inViewport: false,
        shouldPlay: false,
        play() {},
        pause() {},
        mute() {},
        unmute() {},
        updateAudio(enabled) {
            audio.textContent = enabled ? 'Silenciar' : 'Activar audio';
            audio.setAttribute('aria-pressed', String(enabled));
        }
    };
    audio.addEventListener('click', () => chooseAudio(player));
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
                else if (currentAttempt === attempt) notice.textContent = 'Vista previa repetida: hasta 15 segundos.';
            }).catch(error => {
                if (player.shouldPlay && currentAttempt === attempt && !video.error) {
                    notice.textContent = `No se pudo iniciar automáticamente: ${error.message}. Prueba el botón de audio.`;
                }
            });
        };
        player.pause = () => { attempt++; video.pause(); };
        card.append(video);
        observePlayer(video, player);
    } else if (release.media_type === 'youtube' && ReleaseMedia.youtubeId(release.media_url)) {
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
                        notice.textContent = 'Vista previa de YouTube repetida: hasta 15 segundos.';
                        if (player.shouldPlay) player.play();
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
            Store.client.from('product_releases').select('*').eq('product_id', productId).order('created_at', { ascending: false })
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
