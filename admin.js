'use strict';

const adminMessage = document.getElementById('admin-message');
const productMessage = document.getElementById('product-message');
const socialMessage = document.getElementById('social-save-message');
const adminContent = document.getElementById('admin-content');
const loginPanel = document.getElementById('admin-login');
const loginForm = document.getElementById('admin-login-form');
const productForm = document.getElementById('product-form');
const socialForm = document.getElementById('social-form');
const emailForm = document.getElementById('email-form');
const passwordForm = document.getElementById('password-form');
const productList = document.getElementById('admin-products');
const logoutButton = document.getElementById('admin-logout');
const historyList = document.getElementById('purchase-history');
const historyMessage = document.getElementById('history-message');
const historyPrevious = document.getElementById('history-previous');
const historyNext = document.getElementById('history-next');
const transferForm = document.getElementById('transfer-account-form');
const transferMessage = document.getElementById('transfer-account-message');
const transferList = document.getElementById('transfer-accounts');
const checkoutSettingsForm = document.getElementById('checkout-settings-form');
const checkoutSettingsMessage = document.getElementById('checkout-settings-message');
let editingId = null;
let editingTransferId = null;
let productRows = [];
let socialRows = [];
let sessionGeneration = 0;
let historyPage = 0;
let historyHasNext = false;
let historyLoading = false;

function showSection(section) {
    document.querySelectorAll('[data-admin-panel]').forEach(panel => {
        panel.hidden = panel.dataset.adminPanel !== section;
    });
    document.querySelectorAll('#admin-navigation [data-section]').forEach(button => {
        const selected = button.dataset.section === section;
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
    });
    if (section === 'history') loadHistory(0);
    if (section === 'releases') loadAdminReleases();
}

document.getElementById('admin-navigation').addEventListener('click', event => {
    const button = event.target.closest('button[data-section]');
    if (!button) return;
    showSection(button.dataset.section);
});

document.getElementById('admin-navigation').addEventListener('keydown', event => {
    const tabs = [...document.querySelectorAll('#admin-navigation [role="tab"]')];
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    let next;
    if (event.key === 'ArrowDown') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    showSection(tabs[next].dataset.section);
    tabs[next].focus();
});

async function loadHistory(page) {
    if (historyLoading) return;
    historyLoading = true;
    const generation = sessionGeneration;
    historyPrevious.disabled = true;
    historyNext.disabled = true;
    Store.showMessage(historyMessage, 'Cargando historial...');
    try {
        const pageSize = 50;
        const { data, error } = await Store.client.from('purchase_history')
            .select('buyer_email,products,subtotal,discount_amount,discount_code,total,purchased_at,payment_reference')
            .order('purchased_at', { ascending: false }).range(page * pageSize, page * pageSize + pageSize);
        if (error) throw error;
        if (generation !== sessionGeneration) return;
        const fragment = document.createDocumentFragment();
        for (const purchase of data.slice(0, pageSize)) {
            const date = new Date(purchase.purchased_at);
            if (!Array.isArray(purchase.products) || Number.isNaN(date.getTime()) ||
                purchase.products.some(item => !item || typeof item.name !== 'string' ||
                    !Number.isSafeInteger(item.quantity) || item.quantity < 1)) {
                throw new Error('Un registro de compra tiene datos inválidos.');
            }
            const row = document.createElement('div');
            row.className = 'list-item';
            const info = document.createElement('div');
            info.className = 'item-info';
            const name = document.createElement('strong');
            name.textContent = purchase.buyer_email;
            const details = document.createElement('p');
            details.className = 'muted';
            const products = purchase.products.map(item => `${item.name} × ${item.quantity}`).join(', ');
            const discount = purchase.discount_code ? ` (${purchase.discount_code})` : '';
            details.textContent = `${date.toLocaleString()} · ${products} · Subtotal ${Store.money(purchase.subtotal)} · Descuento ${Store.money(purchase.discount_amount)}${discount} · Total ${Store.money(purchase.total)} · Pago ${purchase.payment_reference}`;
            info.append(name, details);
            row.append(info);
            fragment.append(row);
        }
        historyList.replaceChildren(fragment);
        historyPage = page;
        historyHasNext = data.length > pageSize;
        Store.showMessage(historyMessage, data.length ? '' : 'No hay compras confirmadas en esta página.');
    } catch (error) {
        if (generation === sessionGeneration) {
            Store.showMessage(historyMessage, `No se pudo cargar el historial: ${error.message}`, true);
        }
    } finally {
        historyLoading = false;
        if (generation === sessionGeneration) {
            historyPrevious.disabled = historyPage === 0;
            historyNext.disabled = !historyHasNext;
        }
    }
}

historyPrevious.addEventListener('click', () => loadHistory(historyPage - 1));
historyNext.addEventListener('click', () => loadHistory(historyPage + 1));

function resetProductForm() {
    editingId = null;
    productForm.reset();
    productForm.elements.id.readOnly = false;
    document.getElementById('product-form-title').textContent = 'Agregar producto';
    document.getElementById('cancel-edit').hidden = true;
}

function editProduct(product) {
    editingId = product.id;
    for (const name of ['id', 'name', 'price', 'description', 'sales_count', 'image_url']) {
        productForm.elements[name].value = product[name] ?? '';
    }
    productForm.elements.image_file.value = '';
    productForm.elements.id.readOnly = true;
    document.getElementById('product-form-title').textContent = 'Editar producto';
    document.getElementById('cancel-edit').hidden = false;
    showSection('product-form');
    productForm.elements.name.focus();
}

function renderAdminProducts() {
    productList.replaceChildren();
    if (!productRows.length) {
        productList.textContent = 'No hay productos.';
        return;
    }
    for (const product of productRows) {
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
        const details = document.createElement('p');
        details.className = 'muted';
        details.textContent = `ID: ${product.id} · ${Store.money(product.price)} · ${product.sales_count} ventas`;
        info.append(name, details);
        const edit = document.createElement('button');
        edit.className = 'action-button';
        edit.textContent = 'Editar';
        edit.addEventListener('click', () => editProduct(product));
        const remove = document.createElement('button');
        remove.className = 'action-button';
        remove.textContent = 'Eliminar';
        remove.addEventListener('click', async () => {
            if (!window.confirm(`¿Eliminar el producto "${product.name}"?`)) return;
            remove.disabled = true;
            try {
                const { data, error } = await Store.client.from('products').delete().eq('id', product.id).select('id');
                if (error) throw error;
                if (!data.length) throw new Error('No se eliminó el producto. Comprueba los permisos.');
                if (editingId === product.id) resetProductForm();
                await loadProducts();
                Store.showMessage(adminMessage, 'Producto eliminado.');
            } catch (error) { Store.showMessage(adminMessage, `No se pudo eliminar: ${error.message}`, true); }
            finally { remove.disabled = false; }
        });
        row.append(info, edit, remove);
        productList.append(row);
        addOrderControls(row, productList, product.id, product.name, saveProductOrder);
    }
}

async function saveProductOrder(ids) {
    try {
        const { error } = await Store.client.rpc('reorder_products', { p_ids: ids });
        if (error) throw error;
        await loadProducts();
        Store.showMessage(adminMessage, 'Orden de productos guardado.');
    } catch (error) {
        Store.showMessage(adminMessage, `No se pudo guardar el orden: ${error.message}`, true);
        try { await loadProducts(); }
        catch (reloadError) { Store.showMessage(adminMessage, `No se pudo guardar ni actualizar la lista: ${reloadError.message}`, true); }
    }
}

function fillSocialForm() {
    const row = socialRows.find(item => item.name === socialForm.elements.name.value);
    socialForm.elements.link_url.value = row?.link_url || '';
    socialForm.elements.image_url.value = row?.image_url || '';
    socialForm.elements.image_file.value = '';
}

function resetTransferForm() {
    editingTransferId = null;
    transferForm.reset();
    document.getElementById('transfer-account-title').textContent = 'Agregar cuenta';
    document.getElementById('cancel-transfer-edit').hidden = true;
}

function renderTransferAccounts(accounts) {
    transferList.replaceChildren();
    if (!accounts.length) {
        transferList.textContent = 'No hay cuentas configuradas.';
        return;
    }
    for (const account of accounts) {
        const row = document.createElement('div');
        row.className = 'list-item';
        const info = document.createElement('div');
        info.className = 'item-info';
        const bank = document.createElement('strong');
        bank.textContent = account.bank_name;
        const details = document.createElement('p');
        details.className = 'muted';
        details.textContent = `${account.beneficiary} · ${account.account_number}`;
        info.append(bank, details);
        const edit = document.createElement('button');
        edit.className = 'action-button';
        edit.type = 'button';
        edit.textContent = 'Editar';
        edit.addEventListener('click', () => {
            editingTransferId = account.id;
            for (const field of ['bank_name', 'beneficiary', 'account_number']) {
                transferForm.elements[field].value = account[field];
            }
            document.getElementById('transfer-account-title').textContent = 'Editar cuenta';
            document.getElementById('cancel-transfer-edit').hidden = false;
            transferForm.elements.bank_name.focus();
        });
        const remove = document.createElement('button');
        remove.className = 'action-button';
        remove.type = 'button';
        remove.textContent = 'Eliminar';
        remove.addEventListener('click', async () => {
            if (!window.confirm(`¿Eliminar la cuenta de ${account.bank_name}?`)) return;
            remove.disabled = true;
            try {
                const { data, error } = await Store.client.from('transfer_accounts').delete().eq('id', account.id).select('id');
                if (error) throw error;
                if (!data.length) throw new Error('No se eliminó la cuenta. Comprueba los permisos.');
                if (editingTransferId === account.id) resetTransferForm();
                await loadTransferAccounts();
                Store.showMessage(transferMessage, 'Cuenta eliminada.');
            } catch (error) {
                Store.showMessage(transferMessage, `No se pudo eliminar o actualizar la lista: ${error.message}`, true);
            } finally { remove.disabled = false; }
        });
        row.append(info, edit, remove);
        transferList.append(row);
    }
}

async function loadTransferAccounts() {
    const { data, error } = await Store.client.from('transfer_accounts').select('*').order('created_at');
    if (error) throw error;
    renderTransferAccounts(data);
}

async function loadAdminData() {
    const [products, social, branding, transfers, checkoutSettings] = await Promise.all([
        Store.client.from('products').select('*').order('display_order', { nullsFirst: false }).order('created_at').order('id'),
        Store.client.from('social_links').select('*'),
        Store.client.from('store_branding').select('*'),
        Store.client.from('transfer_accounts').select('*').order('created_at'),
        Store.client.from('checkout_settings').select('whatsapp_number').eq('id', 1).maybeSingle()
    ]);
    if (products.error) throw products.error;
    if (social.error) throw social.error;
    productRows = products.data;
    socialRows = social.data;
    renderAdminProducts();
    fillSocialForm();
    for (const field of transferForm.querySelectorAll('input, button')) field.disabled = Boolean(transfers.error);
    for (const field of checkoutSettingsForm.querySelectorAll('input, button')) field.disabled = Boolean(checkoutSettings.error);
    if (transfers.error) Store.showMessage(transferMessage, `No se pudieron cargar las cuentas: ${transfers.error.message}. Recarga el panel para reintentar.`, true);
    else {
        renderTransferAccounts(transfers.data);
        Store.showMessage(transferMessage, '');
    }
    if (checkoutSettings.error) Store.showMessage(checkoutSettingsMessage, `No se pudo cargar WhatsApp: ${checkoutSettings.error.message}. Recarga el panel para reintentar.`, true);
    else {
        checkoutSettingsForm.elements.whatsapp_number.value = checkoutSettings.data?.whatsapp_number || '';
        Store.showMessage(checkoutSettingsMessage, '');
    }
    for (const kind of ['logo', 'banner', 'background']) {
        const form = document.getElementById(`${kind}-form`);
        const notice = document.getElementById(`${kind}-message`);
        for (const field of form.querySelectorAll('input, select, button')) field.disabled = Boolean(branding.error);
        if (branding.error) {
            Store.showMessage(notice, `No se pudieron cargar las imágenes: ${branding.error.message}. Recarga el panel para reintentar.`, true);
        } else {
            const row = branding.data.find(item => item.kind === kind);
            form.elements.image_url.value = row?.image_url || '';
            if (kind === 'background') {
                form.elements.background_mode.value = row?.background_mode || 'color';
                form.elements.background_color.value = row?.background_color || '#2a2a2a';
            }
            Store.showMessage(notice, '');
        }
    }
}

async function loadProducts() {
    const { data, error } = await Store.client.from('products').select('*').order('display_order', { nullsFirst: false }).order('created_at').order('id');
    if (error) throw error;
    productRows = data;
    renderAdminProducts();
}

async function loadSocialLinks() {
    const { data, error } = await Store.client.from('social_links').select('*');
    if (error) throw error;
    socialRows = data;
    fillSocialForm();
}

async function showSession(session) {
    sessionGeneration++;
    adminContent.hidden = true;
    loginPanel.hidden = Boolean(session);
    logoutButton.hidden = !session;
    document.getElementById('admin-email').textContent = session ? session.user.email : '';
    if (!session) return;
    const { data, error } = await Store.client.from('admin_users').select('user_id').eq('user_id', session.user.id).maybeSingle();
    if (error) throw error;
    if (!data) {
        Store.showMessage(adminMessage, 'Esta cuenta no está autorizada como administradora. Solicita acceso o cierra sesión.', true);
        return;
    }
    await loadAdminData();
    adminContent.hidden = false;
    Store.showMessage(adminMessage, '');
}

async function imageUrl(form) {
    const url = form.elements.image_url.value.trim();
    const file = form.elements.image_file.files[0];
    if (!file) {
        if (url && !Store.validUrl(url)) throw new Error('La imagen debe tener un enlace http o https válido.');
        return url || null;
    }
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
        throw new Error('Usa una imagen PNG, JPEG, WebP o GIF.');
    }
    if (file.size > 5 * 1024 * 1024) throw new Error('La imagen no puede superar 5 MB.');
    const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[file.type];
    const path = `${crypto.randomUUID()}.${extension}`;
    const { error } = await Store.client.storage.from('store-images').upload(path, file, { contentType: file.type });
    if (error) throw error;
    return Store.client.storage.from('store-images').getPublicUrl(path).data.publicUrl;
}

async function verifyCurrentPassword(password) {
    const { data, error } = await Store.client.auth.getUser();
    if (error) throw error;
    if (!data.user?.email) throw new Error('No hay una sesión con correo electrónico.');
    const result = await Store.client.auth.signInWithPassword({ email: data.user.email, password });
    if (result.error) throw result.error;
    if (result.data.user?.id !== data.user.id) throw new Error('No se pudo verificar la cuenta actual.');
}

for (const form of [emailForm, passwordForm]) {
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const isEmail = form === emailForm;
        const notice = document.getElementById(isEmail ? 'email-message' : 'password-message');
        const buttons = [emailForm, passwordForm].map(item => item.querySelector('[type=submit]'));
        buttons.forEach(button => { button.disabled = true; });
        Store.showMessage(notice, 'Verificando...');
        try {
            if (!isEmail && form.elements.new_password.value !== form.elements.confirm_password.value) {
                throw new Error('Las contraseñas nuevas no coinciden.');
            }
            await verifyCurrentPassword(form.elements.current_password.value);
            const attributes = isEmail
                ? { email: form.elements.email.value.trim() }
                : { password: form.elements.new_password.value };
            const { data, error } = await Store.client.auth.updateUser(attributes);
            if (error) throw error;
            if (!data.user) throw new Error('No se recibió la cuenta actualizada.');
            document.getElementById('admin-email').textContent = data.user.email || '';
            form.reset();
            Store.showMessage(notice, isEmail && data.user.email !== attributes.email
                ? 'Cambio solicitado. Sigue las instrucciones de confirmación enviadas por Supabase antes de usar el nuevo correo.'
                : isEmail ? 'Correo actualizado.' : 'Contraseña actualizada.');
        } catch (error) {
            Store.showMessage(notice, `No se pudo actualizar la cuenta: ${error.message}`, true);
        } finally {
            form.elements.current_password.value = '';
            if (!isEmail) {
                form.elements.new_password.value = '';
                form.elements.confirm_password.value = '';
            }
            buttons.forEach(button => { button.disabled = false; });
        }
    });
}

for (const kind of ['logo', 'banner', 'background']) {
    const form = document.getElementById(`${kind}-form`);
    const notice = document.getElementById(`${kind}-message`);
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const button = form.querySelector('[type=submit]');
        button.disabled = true;
        Store.showMessage(notice, 'Guardando...');
        try {
            const image_url = await imageUrl(form);
            const row = { kind, image_url };
            if (kind === 'background') {
                row.background_mode = form.elements.background_mode.value;
                row.background_color = form.elements.background_color.value;
                if (row.background_mode === 'image' && !image_url) throw new Error('Elige una imagen para el fondo.');
            }
            const { data, error } = await Store.client.from('store_branding').upsert(row).select('kind');
            if (error) throw error;
            if (!data.length) throw new Error('No se guardó la imagen. Comprueba los permisos.');
            form.elements.image_url.value = image_url || '';
            form.elements.image_file.value = '';
            Store.showMessage(notice, 'Imagen guardada. La tienda se actualizará automáticamente.');
        } catch (error) {
            Store.showMessage(notice, `No se pudo guardar la imagen: ${error.message}`, true);
        } finally {
            button.disabled = false;
        }
    });
}

checkoutSettingsForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = checkoutSettingsForm.querySelector('[type=submit]');
    button.disabled = true;
    try {
        const number = checkoutSettingsForm.elements.whatsapp_number.value.trim();
        if (!/^[1-9][0-9]{7,14}$/.test(number)) throw new Error('Escribe el código de país y el número, solo con dígitos.');
        const { data, error } = await Store.client.from('checkout_settings').upsert({ id: 1, whatsapp_number: number }).select('id');
        if (error) throw error;
        if (!data.length) throw new Error('No se guardó WhatsApp. Comprueba los permisos.');
        Store.showMessage(checkoutSettingsMessage, 'WhatsApp para pedidos guardado.');
    } catch (error) {
        Store.showMessage(checkoutSettingsMessage, `No se pudo guardar WhatsApp: ${error.message}`, true);
    } finally { button.disabled = false; }
});

document.getElementById('cancel-transfer-edit').addEventListener('click', resetTransferForm);
transferForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = transferForm.querySelector('[type=submit]');
    button.disabled = true;
    let saved = false;
    try {
        const row = {};
        for (const field of ['bank_name', 'beneficiary', 'account_number']) row[field] = transferForm.elements[field].value.trim();
        if (!row.bank_name || !row.beneficiary || !row.account_number) throw new Error('Completa todos los datos de la cuenta.');
        const operation = editingTransferId
            ? Store.client.from('transfer_accounts').update(row).eq('id', editingTransferId)
            : Store.client.from('transfer_accounts').insert(row);
        const { data, error } = await operation.select('id');
        if (error) throw error;
        if (!data.length) throw new Error('No se guardó la cuenta. Comprueba los permisos.');
        saved = true;
        resetTransferForm();
        await loadTransferAccounts();
        Store.showMessage(transferMessage, 'Cuenta guardada.');
    } catch (error) {
        Store.showMessage(transferMessage, saved
            ? `La cuenta se guardó, pero no se pudo actualizar la lista: ${error.message}`
            : `No se pudo guardar la cuenta: ${error.message}`, true);
    } finally { button.disabled = false; }
});

loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!Store.client) return Store.showMessage(adminMessage, Store.configurationError(), true);
    const button = loginForm.querySelector('button');
    button.disabled = true;
    try {
        const { data, error } = await Store.client.auth.signInWithPassword({
            email: loginForm.elements.email.value.trim(),
            password: loginForm.elements.password.value
        });
        loginForm.elements.password.value = '';
        if (error) throw error;
        await showSession(data.session);
    } catch (error) { Store.showMessage(adminMessage, `No se pudo acceder: ${error.message}`, true); }
    finally { button.disabled = false; }
});

logoutButton.addEventListener('click', async () => {
    try {
        const { error } = await Store.client.auth.signOut();
        if (error) throw error;
        resetProductForm();
        resetTransferForm();
        resetReleaseForm();
        checkoutSettingsForm.reset();
        transferList.replaceChildren();
        Store.showMessage(transferMessage, '');
        Store.showMessage(checkoutSettingsMessage, '');
        emailForm.reset();
        passwordForm.reset();
        await showSession(null);
        showSection('products');
        historyList.replaceChildren();
        historyPage = 0;
        historyHasNext = false;
        historyPrevious.disabled = true;
        historyNext.disabled = true;
        Store.showMessage(historyMessage, '');
        Store.showMessage(adminMessage, 'Sesión cerrada.');
    } catch (error) { Store.showMessage(adminMessage, `No se pudo cerrar sesión: ${error.message}`, true); }
});

productForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = productForm.querySelector('[type=submit]');
    button.disabled = true;
    Store.showMessage(productMessage, 'Guardando...');
    let saved = false;
    try {
        const id = productForm.elements.id.value.trim();
        const name = productForm.elements.name.value.trim();
        const price = Number(productForm.elements.price.value);
        const sales = Number(productForm.elements.sales_count.value);
        if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || !name || !Number.isFinite(price) || price < 0 ||
            !Number.isInteger(sales) || sales < 0 || sales > 2147483647) {
            throw new Error('Revisa el ID, nombre, precio y número de ventas.');
        }
        const row = {
            id, name, price, sales_count: sales,
            description: productForm.elements.description.value.trim(),
            image_url: await imageUrl(productForm)
        };
        const operation = editingId
            ? Store.client.from('products').update(row).eq('id', editingId)
            : Store.client.from('products').insert(row);
        const { data, error } = await operation.select('id');
        if (error) throw error;
        if (!data.length) throw new Error('No se guardó el producto. Comprueba los permisos.');
        saved = true;
        resetProductForm();
        await loadProducts();
        Store.showMessage(productMessage, 'Producto guardado. La tienda se actualizará automáticamente.');
    } catch (error) {
        Store.showMessage(productMessage, saved
            ? `El producto se guardó, pero no se pudo actualizar la lista: ${error.message}`
            : `No se pudo guardar el producto: ${error.message}`, true);
    }
    finally { button.disabled = false; }
});

document.getElementById('cancel-edit').addEventListener('click', resetProductForm);
socialForm.elements.name.addEventListener('change', fillSocialForm);
socialForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = socialForm.querySelector('[type=submit]');
    button.disabled = true;
    Store.showMessage(socialMessage, 'Guardando...');
    let saved = false;
    try {
        const link = socialForm.elements.link_url.value.trim();
        if (link && !Store.validUrl(link)) throw new Error('El enlace de la red debe ser http o https.');
        const row = { name: socialForm.elements.name.value, link_url: link || null, image_url: await imageUrl(socialForm) };
        const { data, error } = await Store.client.from('social_links').upsert(row).select('name');
        if (error) throw error;
        if (!data.length) throw new Error('No se guardó la red social. Comprueba los permisos.');
        saved = true;
        await loadSocialLinks();
        Store.showMessage(socialMessage, 'Red social guardada. La tienda se actualizará automáticamente.');
    } catch (error) {
        Store.showMessage(socialMessage, saved
            ? `La red social se guardó, pero no se pudo actualizar el formulario: ${error.message}`
            : `No se pudo guardar la red social: ${error.message}`, true);
    }
    finally { button.disabled = false; }
});

if (!Store.client) {
    Store.showMessage(adminMessage, Store.configurationError(), true);
} else {
    Store.client.auth.getSession().then(({ data, error }) => {
        if (error) throw error;
        return showSession(data.session);
    }).catch(error => Store.showMessage(adminMessage, `No se pudo comprobar el acceso: ${error.message}`, true));
}
