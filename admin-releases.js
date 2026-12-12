'use strict';

const releaseForm = document.getElementById('release-form');
const releaseMessage = document.getElementById('release-message');
const releaseList = document.getElementById('release-list');
const releaseOrderProduct = document.getElementById('release-order-product');
let editingReleaseId = null;
let releaseRows = [];
let releaseProducts = [];
let releasesLoading = false;
let releaseSort = null;
let releaseSortDirection = 1;
const releaseCollator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const releaseTypeNames = { image: 'Imagen o GIF', video: 'Video', youtube: 'YouTube' };
const releaseSortLabels = { name: 'Estreno', product: 'Producto', type: 'Tipo de contenido' };

function releaseProductName(release) {
    return releaseProducts.find(item => item.id === release.product_id)?.name || 'Sin producto';
}

document.getElementById('release-sort').addEventListener('click', event => {
    const button = event.target.closest('button[data-sort]');
    if (!button) return;
    const key = button.dataset.sort;
    releaseSortDirection = releaseSort === key ? -releaseSortDirection : 1;
    releaseSort = key;
    document.getElementById('release-manual-order').setAttribute('aria-pressed', 'false');
    for (const item of document.querySelectorAll('#release-sort button[data-sort]')) {
        const selected = item.dataset.sort === key;
        item.setAttribute('aria-pressed', String(selected));
        item.textContent = `${releaseSortLabels[item.dataset.sort]} ${selected ? (releaseSortDirection === 1 ? 'A → Z' : 'Z → A') : '↕'}`;
    }
    renderAdminReleases();
});

document.getElementById('release-manual-order').addEventListener('click', () => {
    releaseSort = null;
    document.getElementById('release-manual-order').setAttribute('aria-pressed', 'true');
    for (const button of document.querySelectorAll('#release-sort button[data-sort]')) {
        button.setAttribute('aria-pressed', 'false');
        button.textContent = `${releaseSortLabels[button.dataset.sort]} ↕`;
    }
    renderAdminReleases();
});
releaseOrderProduct.addEventListener('change', renderAdminReleases);

function resetReleaseForm() {
    editingReleaseId = null;
    releaseForm.reset();
    document.getElementById('release-title').textContent = 'Agregar estreno';
    document.getElementById('release-cancel').hidden = true;
}

function renderReleaseProducts() {
    const select = releaseForm.elements.product_id;
    const previous = select.value;
    const previousFilter = releaseOrderProduct.value;
    select.replaceChildren(new Option('Selecciona un producto', ''));
    releaseOrderProduct.replaceChildren(new Option('Todos los productos', ''));
    for (const product of releaseProducts) {
        select.add(new Option(`${product.name} (${product.id})`, product.id));
        releaseOrderProduct.add(new Option(`${product.name} (${product.id})`, product.id));
    }
    select.value = previous;
    releaseOrderProduct.value = releaseProducts.some(product => product.id === previousFilter) ? previousFilter : '';
}

function renderAdminReleases() {
    releaseList.replaceChildren();
    if (!releaseRows.length) {
        releaseList.textContent = 'No hay estrenos.';
        return;
    }
    const rows = releaseRows.filter(release => !releaseOrderProduct.value || release.product_id === releaseOrderProduct.value);
    if (!rows.length) {
        releaseList.textContent = 'No hay estrenos para este producto.';
        return;
    }
    if (releaseSort) {
        const value = release => releaseSort === 'name' ? release.name
            : releaseSort === 'product' ? releaseProductName(release)
                : releaseTypeNames[release.media_type] || release.media_type;
        rows.sort((a, b) => releaseSortDirection * releaseCollator.compare(value(a), value(b)) ||
            releaseCollator.compare(a.name, b.name) || releaseCollator.compare(a.id, b.id));
    }
    for (const release of rows) {
        const row = document.createElement('div');
        row.className = 'list-item';
        const info = document.createElement('div');
        info.className = 'item-info';
        const title = document.createElement('strong');
        title.textContent = release.name;
        const details = document.createElement('p');
        details.className = 'muted';
        const productName = releaseProductName(release);
        details.textContent = `${productName === 'Sin producto' && !release.product_id ? 'Sin producto: edita para reasignar' : productName} · ${releaseTypeNames[release.media_type] || release.media_type}`;
        info.append(title, details);
        const edit = document.createElement('button');
        edit.className = 'action-button';
        edit.type = 'button';
        edit.textContent = 'Editar';
        edit.addEventListener('click', () => {
            editingReleaseId = release.id;
            releaseForm.elements.product_id.value = release.product_id || '';
            releaseForm.elements.name.value = release.name;
            releaseForm.elements.media_type.value = release.media_type;
            releaseForm.elements.media_url.value = release.media_url;
            releaseForm.elements.media_file.value = '';
            document.getElementById('release-title').textContent = 'Editar estreno';
            document.getElementById('release-cancel').hidden = false;
            releaseForm.elements.name.focus();
        });
        const remove = document.createElement('button');
        remove.className = 'action-button';
        remove.type = 'button';
        remove.textContent = 'Eliminar';
        remove.addEventListener('click', async () => {
            if (!window.confirm(`¿Eliminar el estreno "${release.name}"?`)) return;
            remove.disabled = true;
            try {
                const { data, error } = await Store.client.from('product_releases').delete().eq('id', release.id).select('id');
                if (error) throw error;
                if (!data.length) throw new Error('No se eliminó. Comprueba los permisos.');
                if (editingReleaseId === release.id) resetReleaseForm();
                if (!await loadAdminReleases()) throw new Error('Se eliminó, pero no se pudo actualizar la lista.');
                Store.showMessage(releaseMessage, 'Estreno eliminado. El archivo subido permanece en Storage.');
            } catch (error) {
                Store.showMessage(releaseMessage, `No se pudo eliminar: ${error.message}`, true);
            } finally { remove.disabled = false; }
        });
        row.append(info, edit, remove);
        releaseList.append(row);
        if (releaseOrderProduct.value && !releaseSort) {
            addOrderControls(row, releaseList, release.id, release.name, saveReleaseOrder);
        }
    }
}

async function saveReleaseOrder(ids) {
    const productId = releaseOrderProduct.value;
    try {
        const { error } = await Store.client.rpc('reorder_releases', { p_product_id: productId, p_ids: ids });
        if (error) throw error;
        if (!await loadAdminReleases()) throw new Error('No se pudo actualizar la lista.');
        Store.showMessage(releaseMessage, 'Orden de estrenos guardado.');
    } catch (error) {
        Store.showMessage(releaseMessage, `No se pudo guardar o actualizar el orden: ${error.message}`, true);
        if (await loadAdminReleases()) Store.showMessage(releaseMessage, `No se pudo guardar o actualizar el orden: ${error.message}`, true);
    }
}

async function loadAdminReleases() {
    if (releasesLoading || !Store.client) return false;
    releasesLoading = true;
    const generation = sessionGeneration;
    try {
        const [products, releases] = await Promise.all([
            Store.client.from('products').select('id,name').order('name'),
            Store.client.from('product_releases').select('*').order('display_order', { nullsFirst: false }).order('created_at', { ascending: false }).order('id')
        ]);
        if (products.error) throw products.error;
        if (releases.error) throw releases.error;
        if (generation !== sessionGeneration) return false;
        releaseProducts = products.data;
        releaseRows = releases.data;
        renderReleaseProducts();
        renderAdminReleases();
        Store.showMessage(releaseMessage, '');
        return true;
    } catch (error) {
        if (generation === sessionGeneration) Store.showMessage(releaseMessage, `No se pudieron cargar los estrenos: ${error.message}`, true);
        return false;
    } finally { releasesLoading = false; }
}

async function convertVideo(file) {
    if (file.size > 512 * 1024 * 1024) throw new Error('El video original supera el límite de 512 MB para la conversión en este navegador.');
    Store.showMessage(releaseMessage, 'Descargando el conversor de video; puede tardar varios minutos...');
    const base = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
    const [script, wasm] = await Promise.all([fetch(base + 'ffmpeg-core.js'), fetch(base + 'ffmpeg-core.wasm')]);
    if (!script.ok || !wasm.ok) throw new Error('No se pudo descargar el conversor.');
    const jsUrl = URL.createObjectURL(new Blob([await script.arrayBuffer()], { type: 'text/javascript' }));
    const wasmUrl = URL.createObjectURL(new Blob([await wasm.arrayBuffer()], { type: 'application/wasm' }));
    const workerSource = `
        onmessage = async ({ data }) => {
            try {
                importScripts(data.jsUrl);
                const core = await createFFmpegCore({ mainScriptUrlOrBlob: data.jsUrl + '#' + btoa(JSON.stringify({ wasmURL: data.wasmUrl })) });
                const logs = [];
                core.setLogger(item => { logs.push(item.message); if (logs.length > 12) logs.shift(); });
                core.FS.writeFile('input', new Uint8Array(data.input));
                core.exec('-i', 'input', '-t', '15', '-map', '0:v:0', '-map', '0:a:0?', '-vf',
                    'scale=trunc(iw*min(1\\\\,240/ih)/2)*2:trunc(ih*min(1\\\\,240/ih)/2)*2',
                    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-b:v', '500k',
                    '-c:a', 'libmp3lame', '-b:a', '128k', '-movflags', '+faststart', 'output.mp4');
                if (core.ret !== 0) throw new Error(logs.slice(-4).join(' '));
                const bytes = core.FS.readFile('output.mp4').slice();
                postMessage({ bytes }, [bytes.buffer]);
            } catch (error) { postMessage({ error: String(error.message || error) }); }
        };`;
    const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    try {
        const input = await file.arrayBuffer();
        Store.showMessage(releaseMessage, 'Convirtiendo el video a 240p y 15 segundos...');
        const bytes = await new Promise((resolve, reject) => {
            const worker = new Worker(workerUrl);
            const timer = setTimeout(() => { worker.terminate(); reject(new Error('La conversión excedió 10 minutos.')); }, 600000);
            worker.onmessage = event => {
                clearTimeout(timer);
                worker.terminate();
                if (event.data.error) reject(new Error(event.data.error));
                else resolve(event.data.bytes);
            };
            worker.onerror = event => {
                clearTimeout(timer);
                worker.terminate();
                reject(new Error(event.message || 'Falló el conversor.'));
            };
            worker.postMessage({ input, jsUrl, wasmUrl }, [input]);
        });
        return new Blob([bytes], { type: 'video/mp4' });
    } finally {
        URL.revokeObjectURL(jsUrl);
        URL.revokeObjectURL(wasmUrl);
        URL.revokeObjectURL(workerUrl);
    }
}

async function releaseMediaUrl() {
    const type = releaseForm.elements.media_type.value;
    const file = releaseForm.elements.media_file.files[0];
    let url = releaseForm.elements.media_url.value.trim();
    if (file) {
        if (type === 'youtube') throw new Error('Para YouTube usa un enlace, no un archivo.');
        if (type === 'image') {
            if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('Elige una imagen PNG, JPEG, WebP o GIF.');
            if (file.size > 5 * 1024 * 1024) throw new Error('La imagen supera 5 MB.');
            const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[file.type];
            const bucket = Store.client.storage.from('store-images');
            const path = `${crypto.randomUUID()}.${extension}`;
            const { error } = await bucket.upload(path, file, { contentType: file.type });
            if (error) throw error;
            url = bucket.getPublicUrl(path).data.publicUrl;
        } else {
            if (!file.type.startsWith('video/')) throw new Error('Elige un archivo de video.');
            const converted = await convertVideo(file);
            if (converted.size > 50 * 1024 * 1024) throw new Error('El video convertido supera 50 MB.');
            Store.showMessage(releaseMessage, 'Subiendo video convertido...');
            const bucket = Store.client.storage.from('release-videos');
            const path = `${crypto.randomUUID()}.mp4`;
            const { error } = await bucket.upload(path, converted, { contentType: 'video/mp4' });
            if (error) throw error;
            url = bucket.getPublicUrl(path).data.publicUrl;
        }
    }
    if (!Store.validUrl(url) || url.length > 2048) throw new Error('Escribe un enlace http o https válido, o elige un archivo.');
    if (type === 'youtube' && !ReleaseMedia.youtubeId(url)) throw new Error('Escribe un enlace válido de un video de YouTube.');
    return url;
}

document.getElementById('release-cancel').addEventListener('click', resetReleaseForm);
releaseForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = releaseForm.querySelector('[type=submit]');
    button.disabled = true;
    let saved = false;
    try {
        const productId = releaseForm.elements.product_id.value;
        const name = releaseForm.elements.name.value.trim();
        if (!releaseProducts.some(product => product.id === productId) || !name) throw new Error('Selecciona un producto y escribe un nombre.');
        const row = { product_id: productId, name, media_type: releaseForm.elements.media_type.value, media_url: await releaseMediaUrl() };
        if (editingReleaseId && releaseRows.find(item => item.id === editingReleaseId)?.product_id !== productId) row.display_order = null;
        const operation = editingReleaseId
            ? Store.client.from('product_releases').update(row).eq('id', editingReleaseId)
            : Store.client.from('product_releases').insert(row);
        const { data, error } = await operation.select('id');
        if (error) throw error;
        if (!data.length) throw new Error('No se guardó. Comprueba los permisos.');
        saved = true;
        resetReleaseForm();
        if (!await loadAdminReleases()) throw new Error('Reabre la pestaña para actualizar la lista.');
        Store.showMessage(releaseMessage, 'Estreno guardado.');
    } catch (error) {
        Store.showMessage(releaseMessage, saved ? `El estreno se guardó, pero no se pudo actualizar la lista: ${error.message}` : `No se pudo guardar: ${error.message}`, true);
    } finally { button.disabled = false; }
});
