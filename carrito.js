'use strict';

const items = document.getElementById('cart-items');
const message = document.getElementById('cart-message');
const total = document.getElementById('cart-total');
const checkoutButton = document.getElementById('checkout-button');
const checkoutPanel = document.getElementById('checkout-panel');
const checkoutAccount = document.getElementById('checkout-account');
const checkoutAccountDetails = document.getElementById('checkout-account-details');
const checkoutTotal = document.getElementById('checkout-total');
const checkoutWhatsApp = document.getElementById('checkout-whatsapp');
let cartGeneration = 0;
let checkout = null;

function cartTotal(cart) {
    let cents = 0;
    for (const product of cart) {
        const price = Math.round(Number(product.price) * 100);
        if (!Number.isSafeInteger(price) || price < 0) throw new Error('Un producto tiene un precio inválido.');
        cents += price * product.quantity;
        if (!Number.isSafeInteger(cents)) throw new Error('El total del carrito es demasiado grande.');
    }
    return cents / 100;
}

function updateCheckoutAccount() {
    const account = checkout.accounts.find(item => item.id === checkoutAccount.value);
    if (!account) throw new Error('Selecciona una cuenta para la transferencia.');
    checkoutAccountDetails.replaceChildren();
    for (const [labelText, value] of [
        ['Beneficiario', account.beneficiary],
        ['Banco', account.bank_name],
        ['Número de cuenta', account.account_number]
    ]) {
        const label = document.createElement('label');
        label.textContent = labelText;
        const input = document.createElement('input');
        input.value = value;
        input.readOnly = true;
        input.addEventListener('focus', () => input.select());
        input.addEventListener('click', () => input.select());
        label.append(input);
        checkoutAccountDetails.append(label);
    }
    const lines = checkout.cart.map(product => `- ${product.name} × ${product.quantity}: ${Store.money(cartTotal([product]))} MXN`);
    const text = [
        'Hola, quiero comprar por transferencia:',
        ...lines,
        `Total: ${Store.money(cartTotal(checkout.cart))} MXN`,
        `Cuenta elegida: ${account.bank_name} · ${account.beneficiary} · ${account.account_number}`,
        'Adjuntaré mi comprobante para que verifiquen el pago.'
    ].join('\n');
    checkoutWhatsApp.href = `https://wa.me/${checkout.number}?text=${encodeURIComponent(text)}`;
}

function renderCart() {
    cartGeneration++;
    checkout = null;
    checkoutPanel.hidden = true;
    checkoutButton.disabled = true;
    try {
        const cart = Store.getCart();
        items.replaceChildren();
        total.textContent = `Total orientativo: ${Store.money(cartTotal(cart))} MXN`;
        if (!cart.length) {
            items.textContent = 'Tu carrito está vacío.';
            return;
        }
        checkoutButton.disabled = false;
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
            price.textContent = `${Store.money(product.price)} MXN por unidad · ${Store.money(cartTotal([product]))} MXN`;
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

checkoutButton.addEventListener('click', async () => {
    checkoutButton.disabled = true;
    checkoutPanel.hidden = true;
    checkout = null;
    const generation = cartGeneration;
    Store.showMessage(message, 'Comprobando productos y datos de transferencia...');
    try {
        if (!Store.client) throw new Error(Store.configurationError());
        const cart = Store.getCart();
        if (!cart.length) throw new Error('Tu carrito está vacío.');
        const [products, accounts, settings] = await Promise.all([
            Store.client.from('products').select('id,name,price,image_url').in('id', cart.map(product => product.id)),
            Store.client.from('transfer_accounts').select('id,bank_name,beneficiary,account_number').order('created_at'),
            Store.client.from('checkout_settings').select('whatsapp_number').eq('id', 1).maybeSingle()
        ]);
        if (generation !== cartGeneration) return;
        if (products.error) throw products.error;
        if (accounts.error) throw accounts.error;
        if (settings.error) throw settings.error;
        if (!accounts.data.length || !/^[1-9][0-9]{7,14}$/.test(settings.data?.whatsapp_number || '')) {
            throw new Error('El vendedor todavía no configuró cuentas y WhatsApp para pedidos.');
        }
        let changed = false;
        const verified = cart.map(item => {
            const product = products.data.find(row => row.id === item.id);
            if (!product) throw new Error(`El producto "${item.name}" ya no está disponible. Quítalo del carrito para continuar.`);
            const price = Number(product.price);
            if (!Number.isFinite(price) || price < 0) throw new Error(`El precio de "${product.name}" no es válido.`);
            if (price !== item.price || product.name !== item.name) changed = true;
            return { ...item, name: product.name, price, image_url: product.image_url || '' };
        });
        cartTotal(verified);
        if (changed) {
            Store.saveCart(verified);
            renderCart();
            Store.showMessage(message, 'El catálogo cambió. Revisa los precios actualizados y vuelve a pulsar Comprar.', true);
            return;
        }
        checkout = { cart: verified, accounts: accounts.data, number: settings.data.whatsapp_number };
        checkoutAccount.replaceChildren();
        for (const account of checkout.accounts) {
            const option = document.createElement('option');
            option.value = account.id;
            option.textContent = `${account.bank_name} · ${account.beneficiary}`;
            checkoutAccount.append(option);
        }
        checkoutTotal.textContent = `Total: ${Store.money(cartTotal(verified))} MXN`;
        updateCheckoutAccount();
        checkoutPanel.hidden = false;
        Store.showMessage(message, '');
    } catch (error) {
        if (generation === cartGeneration) Store.showMessage(message, `No se puede continuar: ${error.message}`, true);
    } finally {
        if (generation === cartGeneration) checkoutButton.disabled = false;
    }
});

checkoutAccount.addEventListener('change', () => {
    try { updateCheckoutAccount(); }
    catch (error) {
        checkoutPanel.hidden = true;
        Store.showMessage(message, `No se puede continuar: ${error.message}`, true);
    }
});

window.addEventListener('storage', event => {
    if (event.key === 'centro-streaming-cart-v1' || event.key === null) {
        renderCart();
        Store.showMessage(message, 'El carrito cambió. Revisa los productos antes de comprar.');
    }
});

renderCart();
