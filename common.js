'use strict';

const Store = (() => {
    const config = window.STORE_CONFIG;
    const configured = Boolean(config && config.supabaseUrl && config.supabaseKey);
    let client = null;
    if (configured && window.supabase) {
        client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey);
    }

    function configurationError() {
        if (!configured) return 'Supabase aún no está configurado. Sigue la guía de configuración.';
        if (!client) return 'No se pudo cargar Supabase. Comprueba tu conexión e inténtalo de nuevo.';
        return '';
    }

    function showMessage(element, message, isError = false) {
        element.textContent = message;
        element.classList.toggle('error', isError);
    }

    function validUrl(value) {
        try {
            const url = new URL(value);
            return url.protocol === 'https:' || url.protocol === 'http:';
        } catch {
            return false;
        }
    }

    function money(value) {
        return '$' + Number(value).toFixed(2);
    }

    const cartKey = 'centro-streaming-cart-v1';
    function getCart() {
        try {
            const raw = localStorage.getItem(cartKey);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) throw new Error('formato inválido');
            return parsed.filter(item => item && typeof item.id === 'string' &&
                typeof item.name === 'string' && Number.isFinite(item.price) && item.price >= 0 &&
                Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= 999);
        } catch (error) {
            throw new Error('No se pudo leer el carrito de este navegador: ' + error.message);
        }
    }

    function saveCart(cart) {
        try {
            localStorage.setItem(cartKey, JSON.stringify(cart));
        } catch (error) {
            throw new Error('No se pudo guardar el carrito en este navegador: ' + error.message);
        }
    }

    function updateCartCount() {
        const element = document.getElementById('cart-count');
        if (!element) return;
        try {
            element.textContent = String(getCart().reduce((sum, item) => sum + item.quantity, 0));
        } catch (error) {
            element.textContent = '!';
            element.title = error.message;
        }
    }

    function addToCart(product, quantity) {
        const cart = getCart();
        const existing = cart.find(item => item.id === product.id);
        const newQuantity = (existing ? existing.quantity : 0) + quantity;
        if (!Number.isSafeInteger(newQuantity) || newQuantity > 999 || quantity < 1) {
            throw new Error('La cantidad máxima es 999 por producto.');
        }
        if (existing) {
            Object.assign(existing, { name: product.name, price: Number(product.price), image_url: product.image_url || '', quantity: newQuantity });
        } else {
            cart.push({ id: product.id, name: product.name, price: Number(product.price), image_url: product.image_url || '', quantity });
        }
        saveCart(cart);
        updateCartCount();
    }

    return { client, configurationError, showMessage, validUrl, money, getCart, saveCart, updateCartCount, addToCart };
})();
