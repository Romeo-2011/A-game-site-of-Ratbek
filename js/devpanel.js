// js/devpanel.js
// The staff room. Only the developer account (role = "dev") can see this panel.
// The developer can change the price of every game. server.py checks the role again,
// so a normal player cannot use it even if they send the request by hand.

function renderDevPanel(products, onSaved) {
  const panel = document.getElementById('devPanel');
  const user = ShopAPI.getUser();

  // Hide the panel for guests, normal players, or before the games are loaded.
  if (!user || user.role !== 'dev' || !products.length) {
    panel.hidden = true;
    panel.innerHTML = '';
    return;
  }

  panel.hidden = false;
  panel.innerHTML =
    '<h2>🛠️ Developer panel</h2>' +
    '<p>Staff only. Type a new price in moneta and press Save. The new price is stored in the database and every player sees it.</p>' +
    '<div class="dev-grid">' +
      products.map((p) =>
        '<div class="dev-row">' +
          '<span class="dev-icon">' + (GAME_ICONS[p.id] || '🎮') + '</span>' +
          '<label for="price-' + p.id + '">' + escapeHtml(p.name) + '</label>' +
          '<input id="price-' + p.id + '" type="number" min="0" max="100000" step="1" value="' + p.price + '">' +
          '<button class="btn btn-small btn-yellow" data-save="' + p.id + '" type="button">Save</button>' +
        '</div>'
      ).join('') +
    '</div>';

  panel.querySelectorAll('[data-save]').forEach((btn) => {
    btn.onclick = async () => {
      const id = Number(btn.dataset.save);
      const price = Number(document.getElementById('price-' + id).value);

      if (!Number.isInteger(price) || price < 0 || price > 100000) {
        toast('Price must be a whole number from 0 to 100000.');
        return;
      }

      try {
        const updated = await ShopAPI.setPrice(id, price);
        toast(updated.name + ' now costs ' + updated.price + ' 🪙');
        await onSaved(); // reload the shop so the cards show the new prices
      } catch (err) {
        toast(err.message);
      }
    };
  });
}
