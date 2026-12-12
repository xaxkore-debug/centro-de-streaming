'use strict';

const releasesMessage = document.getElementById('releases-message');
const releasesGrid = document.getElementById('releases-grid');
const players = new Set();
let activeAudio = null;
let youtubePromise = null;

function chooseAudio(player) {
    const enable = activeAudio !== player;
    for (const other of players) other.mute();
    activeAudio = enable ? player : null;
    if (enable) player.unmute();
    for (const other of players) other.updateAudio(other === activeAudio);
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
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'action-button';
    play.textContent = 'Reproducir / pausar';
    const audio = document.createElement('button');
    audio.type = 'button';
    audio.className = 'action-button';
    audio.textContent = 'Activar audio';
    audio.setAttribute('aria-pressed', 'false');
    controls.append(play, audio);
    const player = {
        mute() {},
        unmute() {},
        updateAudio(enabled) {
            audio.textContent = enabled ? 'Silenciar' : 'Activar audio';
            audio.setAttribute('aria-pressed', String(enabled));
        }
    };
    players.add(player);
    audio.addEventListener('click', () => chooseAudio(player));
    if (release.media_type === 'video') {
        const video = document.createElement('video');
        video.src = release.media_url;
        video.muted = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.addEventListener('timeupdate', () => {
            if (video.currentTime >= 15) { video.pause(); video.currentTime = 0; }
        });
        video.addEventListener('seeking', () => {
            if (video.currentTime > 15) video.currentTime = 0;
        });
        video.addEventListener('error', () => {
            notice.textContent = 'No se pudo mostrar el video. Usa un enlace directo compatible o uno de YouTube.';
            play.disabled = true;
            audio.disabled = true;
        });
        player.mute = () => { video.muted = true; };
        player.unmute = () => { video.muted = false; };
        play.addEventListener('click', async () => {
            try {
                if (video.paused) await video.play();
                else video.pause();
                notice.textContent = 'Vista previa: hasta 15 segundos.';
            } catch (error) {
                notice.textContent = `No se pudo reproducir: ${error.message}. Prueba un enlace de YouTube.`;
            }
        });
        card.append(video);
        video.play().catch(() => {
            if (!video.error) notice.textContent = 'Pulsa Reproducir para ver la vista previa.';
        });
    } else if (release.media_type === 'youtube' && ReleaseMedia.youtubeId(release.media_url)) {
        const target = document.createElement('div');
        card.append(target);
        play.disabled = true;
        audio.disabled = true;
        notice.textContent = 'Cargando vista previa de YouTube...';
        loadYouTube().then(YT => {
            new YT.Player(target, {
                host: 'https://www.youtube-nocookie.com',
                videoId: ReleaseMedia.youtubeId(release.media_url),
                playerVars: { autoplay: 0, controls: 0, playsinline: 1, end: 15 },
                events: {
                    onReady(event) {
                        const yt = event.target;
                        yt.mute();
                        yt.playVideo();
                        window.setInterval(() => {
                            if (yt.getPlayerState() === YT.PlayerState.PLAYING && yt.getCurrentTime() >= 15) {
                                yt.pauseVideo();
                                yt.seekTo(0, true);
                            }
                        }, 200);
                        player.mute = () => yt.mute();
                        player.unmute = () => yt.unMute();
                        play.disabled = false;
                        audio.disabled = false;
                        play.addEventListener('click', () => {
                            if (yt.getPlayerState() === YT.PlayerState.PLAYING) yt.pauseVideo();
                            else {
                                if (yt.getCurrentTime() >= 15) yt.seekTo(0, true);
                                yt.playVideo();
                            }
                        });
                        notice.textContent = 'Vista previa de YouTube: hasta 15 segundos.';
                    },
                    onError() {
                        notice.textContent = 'YouTube no permite mostrar este video aquí. Prueba otro enlace de YouTube.';
                        play.disabled = true;
                        audio.disabled = true;
                    }
                }
            });
        }).catch(error => { notice.textContent = `${error.message} No se pudo mostrar la vista previa.`; });
    } else {
        notice.textContent = 'Formato incompatible. Usa un video directo o un enlace de YouTube.';
        play.disabled = true;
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
