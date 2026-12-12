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
    controls.setAttribute('aria-label', 'Controles de vista previa');
    const stage = document.createElement('div');
    stage.className = 'view-stage';
    const frame = document.createElement('iframe');
    frame.title = 'Vista previa de la tienda';
    stage.append(frame);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'view-switch-button view-close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Cerrar vista previa');
    close.title = 'Cerrar vista previa';
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
        frame.removeAttribute('src');
        previewWidth = initialWidth();
        updateButtons();
        document.dispatchEvent(new CustomEvent('store-preview-change', { detail: false }));
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && dialog.open) dialog.close();
    });

    function initialWidth() {
        return window.matchMedia('(max-width: 640px)').matches ? 375 : 1024;
    }
    let previewWidth = initialWidth();
    const buttons = [];
    const phone = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 19h4"/></svg>';
    const desktop = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="1"/><path d="M12 17v4M8 21h8"/></svg>';
    function updateButtons() {
        const isDesktop = previewWidth === 1024;
        for (const button of buttons) {
            button.setAttribute('aria-checked', String(isDesktop));
            button.title = isDesktop ? 'Cambiar a vista de teléfono' : 'Cambiar a vista de computadora';
            button.innerHTML = isDesktop ? desktop : phone;
        }
        dialog.setAttribute('aria-label', isDesktop ? 'Vista previa de computadora' : 'Vista previa de teléfono');
    }
    function resizePreview() {
        if (!dialog.open) return;
        const scale = Math.min(1, stage.clientWidth / previewWidth);
        frame.style.width = `${previewWidth}px`;
        frame.style.height = `${stage.clientHeight / scale}px`;
        frame.style.transform = `scale(${scale})`;
    }
    function selectView(width) {
        previewWidth = width;
        updateButtons();
        if (!dialog.open) {
            frame.src = document.body.classList.contains('store-mode') || location.pathname.endsWith('estrenos.html') || location.pathname.endsWith('carrito.html')
                ? location.href : 'index.html';
            dialog.showModal();
            document.dispatchEvent(new CustomEvent('store-preview-change', { detail: true }));
        }
        resizePreview();
    }
    function createButton() {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'view-switch-button';
        button.setAttribute('role', 'switch');
        button.setAttribute('aria-label', 'Vista de computadora');
        button.addEventListener('click', () => selectView(previewWidth === 375 ? 1024 : 375));
        buttons.push(button);
        return button;
    }
    toolbar.append(createButton());
    controls.append(createButton(), close);
    dialog.append(controls, stage);
    document.body.append(toolbar, dialog);
    updateButtons();
    if ('ResizeObserver' in window) new ResizeObserver(resizePreview).observe(stage);
    else window.addEventListener('resize', resizePreview);
    window.addEventListener('resize', () => {
        if (!dialog.open) {
            previewWidth = initialWidth();
            updateButtons();
        }
    });
}
