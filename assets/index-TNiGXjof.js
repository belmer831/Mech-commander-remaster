
const url = new URL(location.href);
function retry() {
  url.searchParams.set('launchRetry', String(Date.now()));
  location.replace(url.href);
}
if (!url.searchParams.has('launchRetry')) retry();
else {
  const button = document.createElement('button');
  button.textContent = 'Reload game';
  button.style.cssText = 'position:fixed;z-index:9999;top:50%;left:50%;transform:translate(-50%,-50%);padding:16px 24px;font:600 16px system-ui;background:#ffc36a;border:none';
  button.onclick = retry;
  document.body.appendChild(button);
}