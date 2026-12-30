// Combat fixtures exercise the full squad. Unlock the mechs separately from
// training progress, just as the Garage debug control does.
async function fullRoster(page) {
  await page.waitForSelector('#hud .garage-tabs');
  if (await page.evaluate(() => __camp().roster.length === 3)) return;
  const click = key => page.locator('button[data-a='+key+']').evaluate(el=>el.click());
  await click('settings');
  await click('unlock-mechs');
  await page.waitForSelector('[data-a=unlock-mechs]:disabled');
  await click('close');
}

// Save IDs survive insertion of new missions. Keep the expected order
// independent from the game's sort so progression tests catch a reorder.
const order = ['tut0','tut1','tutAir','tut2','tut3','tut4','tut5','tut6','tut7','tut8','tut9'];
module.exports = async function trainingProgress(page, wins = order.length) {
  if (wins === order.length) await fullRoster(page);
  await page.evaluate(ids => {
    const stars = Object.fromEntries(ids.map(id=>[id, 1]));
    localStorage.setItem('mech-tutorial-stars', JSON.stringify(stars));
  }, order.slice(0,wins));
};
module.exports.fullRoster = fullRoster;
module.exports.order = order;
