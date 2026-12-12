'use strict';

function addOrderControls(row, container, id, name, save) {
    row.dataset.orderId = id;
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'action-button order-handle';
    handle.textContent = '⠿';
    handle.setAttribute('aria-label', `Arrastrar ${name}`);
    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'action-button';
    up.textContent = '↑';
    up.setAttribute('aria-label', `Subir ${name}`);
    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'action-button';
    down.textContent = '↓';
    down.setAttribute('aria-label', `Bajar ${name}`);
    let highlighted = null;
    function clearHighlight() {
        if (highlighted) highlighted.classList.remove('order-drop-target');
        highlighted = null;
    }

    async function move(target, after) {
        if (!target || target === row || container.dataset.orderSaving) return;
        if (after) target.after(row);
        else target.before(row);
        container.dataset.orderSaving = 'true';
        for (const button of container.querySelectorAll('button')) button.disabled = true;
        try {
            await save([...container.querySelectorAll(':scope > [data-order-id]')].map(item => item.dataset.orderId));
        } finally {
            delete container.dataset.orderSaving;
            for (const button of container.querySelectorAll('button')) button.disabled = false;
        }
    }

    up.addEventListener('click', () => move(row.previousElementSibling, false));
    down.addEventListener('click', () => move(row.nextElementSibling, true));
    handle.addEventListener('pointerdown', event => {
        if (event.button !== 0 || container.dataset.orderSaving) return;
        event.preventDefault();
        handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', event => {
        if (!handle.hasPointerCapture(event.pointerId)) return;
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-order-id]');
        clearHighlight();
        if (target && target.parentElement === container && target !== row) {
            highlighted = target;
            highlighted.classList.add('order-drop-target');
        }
    });
    handle.addEventListener('pointercancel', clearHighlight);
    handle.addEventListener('pointerup', event => {
        if (!handle.hasPointerCapture(event.pointerId)) return;
        handle.releasePointerCapture(event.pointerId);
        clearHighlight();
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-order-id]');
        if (!target || target.parentElement !== container) return;
        const rect = target.getBoundingClientRect();
        move(target, event.clientY > rect.top + rect.height / 2);
    });
    row.prepend(handle, up, down);
}
