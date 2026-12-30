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

module.exports = async function trainingProgress(page, wins = 10) {
  if (wins === 10) await fullRoster(page);
  await page.evaluate(n => {
    const stars = Object.fromEntries(Array.from({length:n}, (_,i)=>['tut'+i, 1]));
    // Older fixtures pass the numeric suffix of the next exercise.
    if (n > 2) stars.tutAir = 1;
    localStorage.setItem('mech-tutorial-stars', JSON.stringify(stars));
  }, wins);
};
module.exports.fullRoster = fullRoster;
