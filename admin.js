'use strict';

const adminMessage = document.getElementById('admin-message');
const productMessage = document.getElementById('product-message');
const socialMessage = document.getElementById('social-save-message');
const adminContent = document.getElementById('admin-content');
const loginPanel = document.getElementById('admin-login');
const loginForm = document.getElementById('admin-login-form');
const productForm = document.getElementById('product-form');
const socialForm = document.getElementById('social-form');
const productList = document.getElementById('admin-products');
const logoutButton = document.getElementById('admin-logout');
let editingId = null;
let productRows = [];
let socialRows = [];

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
    productForm.scrollIntoView({ behavior: 'smooth' });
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
    }
}

function fillSocialForm() {
    const row = socialRows.find(item => item.name === socialForm.elements.name.value);
    socialForm.elements.link_url.value = row?.link_url || '';
    socialForm.elements.image_url.value = row?.image_url || '';
    socialForm.elements.image_file.value = '';
}

async function loadAdminData() {
    const [products, social] = await Promise.all([
        Store.client.from('products').select('*').order('created_at'),
        Store.client.from('social_links').select('*')
    ]);
    if (products.error) throw products.error;
    if (social.error) throw social.error;
    productRows = products.data;
    socialRows = social.data;
    renderAdminProducts();
    fillSocialForm();
}

async function loadProducts() {
    const { data, error } = await Store.client.from('products').select('*').order('created_at');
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
        await showSession(null);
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
