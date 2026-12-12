'use strict';

if (window.top === window.self) {
    const toolbar = document.createElement('div');
    toolbar.className = 'view-switch';
    toolbar.setAttribute('role', 'group');
    toolbar.setAttribute('aria-label', 'Vista previa de la tienda');
    const dialog = document.createElement('dialog');
    dialog.className = 'view-dialog';
    dialog.setAttribute('aria-label', 'Vista previa de la tienda');
    const controls = document.createElement('div');
    controls.className = 'view-dialog-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Tamaño de vista previa');
    const stage = document.createElement('div');
    stage.className = 'view-stage';
    const frame = document.createElement('iframe');
    frame.title = 'Vista previa de la tienda';
    stage.append(frame);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'view-switch-button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Cerrar vista previa');
    close.title = 'Cerrar vista previa';
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
        frame.removeAttribute('src');
        for (const button of buttons) button.setAttribute('aria-pressed', 'false');
        document.dispatchEvent(new CustomEvent('store-preview-change', { detail: false }));
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && dialog.open) dialog.close();
    });

    let previewWidth = 375;
    const buttons = [];
    function resizePreview() {
        if (!dialog.open) return;
        const scale = Math.min(1, stage.clientWidth / previewWidth);
        frame.style.width = `${previewWidth}px`;
        frame.style.height = `${stage.clientHeight / scale}px`;
        frame.style.transform = `scale(${scale})`;
    }
    function selectView(width) {
        previewWidth = width;
        for (const button of buttons) button.setAttribute('aria-pressed', String(Number(button.dataset.width) === width));
        if (!dialog.open) {
            frame.src = document.body.classList.contains('store-mode') || location.pathname.endsWith('estrenos.html') || location.pathname.endsWith('carrito.html')
                ? location.href : 'index.html';
            dialog.showModal();
            document.dispatchEvent(new CustomEvent('store-preview-change', { detail: true }));
        }
        resizePreview();
    }
    function createButton(width, label, icon) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'view-switch-button';
        button.dataset.width = String(width);
        button.setAttribute('aria-label', label);
        button.setAttribute('aria-pressed', 'false');
        button.title = label;
        button.innerHTML = icon;
        button.addEventListener('click', () => selectView(width));
        buttons.push(button);
        return button;
    }
    const phone = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 19h4"/></svg>';
    const desktop = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="1"/><path d="M12 17v4M8 21h8"/></svg>';
    toolbar.append(createButton(375, 'Vista de teléfono', phone), createButton(1024, 'Vista de computadora', desktop));
    controls.append(createButton(375, 'Vista de teléfono', phone), createButton(1024, 'Vista de computadora', desktop), close);
    dialog.append(controls, stage);
    document.body.append(toolbar, dialog);
    if ('ResizeObserver' in window) new ResizeObserver(resizePreview).observe(stage);
    else window.addEventListener('resize', resizePreview);
}
