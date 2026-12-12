'use strict';

const catalogMessage = document.getElementById('catalog-message');
const socialMessage = document.getElementById('social-message');
const brandingMessage = document.getElementById('branding-message');
const grid = document.getElementById('products-grid');
const search = document.getElementById('product-search');
const socialNames = ['Facebook', 'Twitter', 'Instagram', 'WhatsApp', 'TikTok', 'Telegram'];
let productSnapshot = null;
let socialSnapshot = null;
let brandingSnapshot = null;
let catalogLoadFailed = false;
let refreshInProgress = false;
let brandingQueryError = '';
let supportUrl = '';
let backgroundLoadVersion = 0;
const brandingImageErrors = new Set();

function showBrandingErrors() {
    const errors = [...brandingImageErrors];
    const message = brandingQueryError || (errors.length ? `No se pudo cargar la imagen: ${errors.join(', ')}.` : '');
    Store.showMessage(brandingMessage, message, Boolean(message));
}

function renderBranding(rows) {
    for (const kind of ['logo', 'banner']) {
        const row = rows.find(item => item.kind === kind);
        const image = document.getElementById(`${kind}-image`);
        const setVisible = visible => {
            image.hidden = !visible;
        };
        brandingImageErrors.delete(kind);
        setVisible(false);
        image.onload = null;
        image.onerror = null;
        if (row?.image_url && Store.validUrl(row.image_url)) {
            image.onload = () => {
                setVisible(true);
                brandingImageErrors.delete(kind);
                showBrandingErrors();
            };
            image.onerror = () => {
                setVisible(false);
                brandingImageErrors.add(kind);
                showBrandingErrors();
            };
            image.src = row.image_url;
        } else {
            image.removeAttribute('src');
        }
    }
    const row = rows.find(item => item.kind === 'background');
    const version = ++backgroundLoadVersion;
    const body = document.body;
    brandingImageErrors.delete('fondo');
    if (!row) {
        body.classList.remove('custom-background');
        for (const property of ['background-color', 'background-image', 'background-size', 'background-repeat']) {
            body.style.removeProperty(property);
        }
    } else {
        body.classList.add('custom-background');
        body.style.backgroundColor = row.background_color;
        body.style.backgroundImage = 'none';
        body.style.backgroundRepeat = 'repeat-y';
        body.style.backgroundSize = '100% auto';
        if (row.background_mode === 'image' && Store.validUrl(row.image_url)) {
            const image = new Image();
            image.onload = () => {
                if (version !== backgroundLoadVersion) return;
                body.style.backgroundImage = `url("${new URL(row.image_url).href.replace(/"/g, '%22')}")`;
                brandingImageErrors.delete('fondo');
                showBrandingErrors();
            };
            image.onerror = () => {
                if (version !== backgroundLoadVersion) return;
                brandingImageErrors.add('fondo');
                showBrandingErrors();
            };
            image.src = row.image_url;
        }
    }
    showBrandingErrors();
}

function iconUrl(name) {
    const colors = ['#1877f2', '#222222', '#c13584', '#25d366', '#111111', '#229ed9'];
    const letters = ['f', 'X', 'IG', 'W', 'T', '➤'];
    const i = socialNames.indexOf(name);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="${colors[i]}"/><text x="24" y="32" fill="white" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="${i === 2 ? 18 : 25}">${letters[i]}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function renderSocial(rows) {
    const container = document.getElementById('social-links');
    container.replaceChildren();
    const whatsapp = rows.find(item => item.name === 'WhatsApp');
    supportUrl = whatsapp && Store.validUrl(whatsapp.link_url) ? whatsapp.link_url : '';
    for (const name of socialNames) {
        const row = rows.find(item => item.name === name);
        const linked = row && Store.validUrl(row.link_url);
        const element = document.createElement(linked ? 'a' : 'span');
        if (linked) {
            element.href = row.link_url;
            element.target = '_blank';
            element.rel = 'noopener noreferrer';
        } else {
            element.title = `${name}: enlace aún no configurado`;
        }
        element.setAttribute('aria-label', name);
        const image = document.createElement('img');
        image.src = row && Store.validUrl(row.image_url) ? row.image_url : iconUrl(name);
        image.alt = name;
        image.onerror = () => { image.onerror = null; image.src = iconUrl(name); };
        element.append(image);
        container.append(element);
    }
}

function attachCard(card, product) {
    const display = card.querySelector('.qty-display');
    const buttons = card.querySelectorAll('.qty-btn');
    const add = card.querySelector('.add-cart-btn');
    buttons[0].addEventListener('click', () => { display.textContent = String(Math.max(1, Number(display.textContent) - 1)); });
    buttons[1].addEventListener('click', () => { display.textContent = String(Math.min(999, Number(display.textContent) + 1)); });
    add.addEventListener('click', () => {
        try {
            Store.addToCart(product, Number(display.textContent));
            Store.showMessage(catalogMessage, `${product.name} se agregó al carrito.`);
        } catch (error) {
            Store.showMessage(catalogMessage, error.message, true);
        }
    });
    card.dataset.search = `${product.name} ${product.description || ''}`.toLocaleLowerCase();
}

function attachDemoCards() {
    grid.querySelectorAll('.product-card').forEach((card, index) => {
        attachCard(card, {
            id: `demo-${index + 1}`,
            name: card.querySelector('.product-name').textContent.trim(),
            price: Number(card.querySelector('.price-current').textContent.replace('$', '')),
            description: card.textContent,
            image_url: ''
        });
    });
}

function renderProducts(products) {
    const quantities = new Map([...grid.querySelectorAll('.product-card[data-product-id]')].map(card =>
        [card.dataset.productId, card.querySelector('.qty-display').textContent]));
    grid.replaceChildren();
    for (const product of products) {
        const card = document.createElement('article');
        card.className = 'product-card';
        card.dataset.productId = product.id;
        const imageBox = document.createElement('div');
        imageBox.className = 'product-image';
        if (product.image_url && Store.validUrl(product.image_url)) {
            const image = document.createElement('img');
            image.src = product.image_url;
            image.alt = product.name;
            image.loading = 'lazy';
            image.onerror = () => { imageBox.textContent = '🛍️'; };
            imageBox.append(image);
        } else {
            imageBox.textContent = product.image_emoji || '🛍️';
        }
        const details = document.createElement('div');
        details.className = 'product-details';
        const name = document.createElement('div');
        name.className = 'product-name';
        name.textContent = product.name;
        const description = document.createElement('p');
        description.className = 'product-description';
        description.textContent = product.description || '';
        const price = document.createElement('div');
        price.className = 'price-current';
        price.textContent = Store.money(product.price);
        const sales = document.createElement('p');
        sales.className = 'product-availability';
        sales.textContent = `${product.sales_count} ventas`;
        const controls = document.createElement('div');
        controls.className = 'quantity-section';
        controls.innerHTML = '<div class="quantity-controls"><button class="qty-btn" type="button" aria-label="Reducir cantidad">−</button><span class="qty-display">1</span><button class="qty-btn" type="button" aria-label="Aumentar cantidad">+</button></div>';
        if (quantities.has(product.id)) controls.querySelector('.qty-display').textContent = quantities.get(product.id);
        const add = document.createElement('button');
        add.className = 'add-cart-btn';
        add.type = 'button';
        add.textContent = '🛒 Agregar';
        const releases = document.createElement('a');
        releases.className = 'release-link';
        releases.href = `estrenos.html?producto=${encodeURIComponent(product.id)}`;
        releases.textContent = 'Ver estrenos';
        details.append(name, description, price, sales, controls, add, releases);
        card.append(imageBox, details);
        attachCard(card, product);
        grid.append(card);
    }
    applySearch();
}

function applySearch() {
    const value = search.value.trim().toLocaleLowerCase();
    grid.querySelectorAll('.product-card').forEach(card => { card.hidden = !card.dataset.search.includes(value); });
}

async function refreshStore() {
    if (refreshInProgress) return;
    refreshInProgress = true;
    try {
        await Promise.all([
            (async () => {
                try {
                    const { data, error } = await Store.client.from('products').select('*').order('display_order', { nullsFirst: false }).order('created_at').order('id');
                    if (error) throw error;
                    const snapshot = JSON.stringify(data);
                    if (snapshot !== productSnapshot) {
                        renderProducts(data);
                        productSnapshot = snapshot;
                        if (data.length) Store.showMessage(catalogMessage, '');
                    }
                    if (!data.length) Store.showMessage(catalogMessage, 'Todavía no hay productos publicados.');
                    else if (catalogLoadFailed) Store.showMessage(catalogMessage, '');
                    catalogLoadFailed = false;
                } catch (error) {
                    catalogLoadFailed = true;
                    Store.showMessage(catalogMessage, `No se pudieron actualizar los productos: ${error.message}. Se muestra el catálogo anterior.`, true);
                }
            })(),
            (async () => {
                try {
                    const { data, error } = await Store.client.from('social_links').select('*').order('name');
                    if (error) throw error;
                    const snapshot = JSON.stringify(data);
                    if (snapshot !== socialSnapshot) {
                        renderSocial(data);
                        socialSnapshot = snapshot;
                    }
                    Store.showMessage(socialMessage, '');
                } catch (error) {
                    Store.showMessage(socialMessage, `No se pudieron actualizar las redes sociales: ${error.message}`, true);
                }
            })(),
            (async () => {
                try {
                    const { data, error } = await Store.client.from('store_branding').select('*').order('kind');
                    if (error) throw error;
                    const snapshot = JSON.stringify(data);
                    brandingQueryError = '';
                    if (snapshot !== brandingSnapshot || brandingImageErrors.size) {
                        renderBranding(data);
                        brandingSnapshot = snapshot;
                    }
                    showBrandingErrors();
                } catch (error) {
                    brandingQueryError = `No se pudo actualizar el logo y el encabezado: ${error.message}. Se conserva el diseño anterior.`;
                    showBrandingErrors();
                }
            })()
        ]);
    } finally {
        refreshInProgress = false;
    }
}

function loadStore() {
    renderSocial([]);
    attachDemoCards();
    Store.updateCartCount();
    window.addEventListener('storage', event => {
        if (event.key === 'centro-streaming-cart-v1' || event.key === null) Store.updateCartCount();
    });
    document.addEventListener('store-preview-change', event => {
        if (!event.detail) Store.updateCartCount();
    });
    search.addEventListener('input', applySearch);
    if (!Store.client) {
        Store.showMessage(catalogMessage, `${Store.configurationError()} Productos de demostración.`, true);
        return;
    }
    refreshStore();
    window.setInterval(() => {
        if (document.visibilityState === 'visible') refreshStore();
    }, 15000);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') refreshStore();
    });
    window.addEventListener('focus', refreshStore);
}

const dialog = document.getElementById('auth-dialog');
const authForm = document.getElementById('auth-form');
const authMessage = document.getElementById('auth-message');
let authMode = 'login';

function openSupport(fromAuth = false) {
    if (!supportUrl) {
        const message = 'El soporte por WhatsApp aún no está disponible.';
        if (fromAuth) Store.showMessage(authMessage, message, true);
        else window.alert(message);
        return;
    }
    window.open(supportUrl, '_blank', 'noopener,noreferrer');
}

document.getElementById('support-button').addEventListener('click', () => openSupport());
document.getElementById('auth-help').addEventListener('click', () => openSupport(true));

function openAuth(mode) {
    authMode = mode;
    authForm.reset();
    Store.showMessage(authMessage, Store.configurationError(), Boolean(Store.configurationError()));
    document.getElementById('auth-title').textContent = mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta';
    authForm.elements.password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    dialog.showModal();
}

function renderSession(session) {
    const loggedIn = Boolean(session);
    document.getElementById('account-title').textContent = loggedIn ? 'Tu cuenta' : '¿Quieres comprar?';
    document.getElementById('account-message').textContent = loggedIn ? `Sesión iniciada: ${session.user.email}` : 'Crea una cuenta gratis o inicia sesión';
    document.getElementById('login-button').hidden = loggedIn;
    document.getElementById('register-button').hidden = loggedIn;
    document.getElementById('logout-button').hidden = !loggedIn;
}

document.getElementById('login-button').addEventListener('click', () => openAuth('login'));
document.getElementById('register-button').addEventListener('click', () => openAuth('register'));
document.getElementById('close-auth').addEventListener('click', () => dialog.close());
authForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!Store.client) return Store.showMessage(authMessage, Store.configurationError(), true);
    const button = authForm.querySelector('[type=submit]');
    button.disabled = true;
    try {
        const credentials = { email: authForm.elements.email.value.trim(), password: authForm.elements.password.value };
        if (authMode === 'register' && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(credentials.email)) {
            throw new Error('Introduce un correo con un dominio válido, por ejemplo nombre@ejemplo.com.');
        }
        const result = authMode === 'login'
            ? await Store.client.auth.signInWithPassword(credentials)
            : await Store.client.auth.signUp(credentials);
        if (result.error) throw result.error;
        authForm.elements.password.value = '';
        if (result.data.session) {
            dialog.close();
            renderSession(result.data.session);
        } else {
            Store.showMessage(authMessage, 'Revisa la configuración de autenticación de Supabase: no se inició sesión automáticamente.', true);
        }
    } catch (error) {
        Store.showMessage(authMessage, `No fue posible acceder: ${error.message}`, true);
    } finally {
        button.disabled = false;
    }
});
document.getElementById('logout-button').addEventListener('click', async () => {
    try {
        const { error } = await Store.client.auth.signOut();
        if (error) throw error;
        renderSession(null);
    } catch (error) {
        Store.showMessage(catalogMessage, `No se pudo cerrar sesión: ${error.message}`, true);
    }
});

loadStore();
if (Store.client) {
    Store.client.auth.getSession().then(({ data, error }) => {
        if (error) throw error;
        renderSession(data.session);
    }).catch(error => Store.showMessage(catalogMessage, `No se pudo comprobar la sesión: ${error.message}`, true));
    Store.client.auth.onAuthStateChange((_event, session) => renderSession(session));
}
