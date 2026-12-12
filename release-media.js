'use strict';

const ReleaseMedia = (() => {
    function youtubeId(value) {
        try {
            const url = new URL(value);
            const host = url.hostname.toLowerCase();
            let id = '';
            if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
            else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) {
                if (url.pathname === '/watch') id = url.searchParams.get('v') || '';
                else {
                    const match = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/);
                    if (match) id = match[1];
                }
            }
            return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
        } catch {
            return null;
        }
    }

    return { youtubeId };
})();
