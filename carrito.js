'use strict';

const items = document.getElementById('cart-items');
const message = document.getElementById('cart-message');
const total = document.getElementById('cart-total');

function renderCart() {
    try {
        const cart = Store.getCart();
        items.replaceChildren();
        total.textContent = `Total orientativo: ${Store.money(cart.reduce((sum, item) => sum + item.price * item.quantity, 0))}`;
        if (!cart.length) {
            items.textContent = 'Tu carrito está vacío.';
            return;
        }
        for (const product of cart) {
            const row = document.createElement('div');
            row.className = 'list-item';
            if (product.image_url && Store.validUrl(product.image_url)) {
                const image = document.createElement('img');
                image.src = product.image_url;
                image.alt = '';
                row.append(image);
            }
            const info = document.createElement('div');
            info.className = 'item-info';
            const name = document.createElement('strong');
            name.textContent = product.name;
            const price = document.createElement('p');
            price.className = 'muted';
            price.textContent = `${Store.money(product.price)} por unidad · ${Store.money(product.price * product.quantity)}`;
            info.append(name, price);
            const label = document.createElement('label');
            label.textContent = 'Cantidad';
            const quantity = document.createElement('input');
            quantity.type = 'number';
            quantity.min = '1';
            quantity.max = '999';
            quantity.value = String(product.quantity);
            quantity.style.width = '75px';
            quantity.addEventListener('change', () => {
                const value = Number(quantity.value);
                if (!Number.isSafeInteger(value) || value < 1 || value > 999) {
                    Store.showMessage(message, 'La cantidad debe estar entre 1 y 999.', true);
                    quantity.value = String(product.quantity);
                    return;
                }
                try {
                    product.quantity = value;
                    Store.saveCart(cart);
                    Store.showMessage(message, '');
                    renderCart();
                } catch (error) { Store.showMessage(message, error.message, true); }
            });
            label.append(quantity);
            const remove = document.createElement('button');
            remove.className = 'action-button';
            remove.textContent = 'Quitar';
            remove.addEventListener('click', () => {
                try {
                    Store.saveCart(cart.filter(item => item.id !== product.id));
                    Store.showMessage(message, '');
                    renderCart();
                } catch (error) { Store.showMessage(message, error.message, true); }
            });
            row.append(info, label, remove);
            items.append(row);
        }
    } catch (error) { Store.showMessage(message, error.message, true); }
}

renderCart();
