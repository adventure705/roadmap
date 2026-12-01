const libraries = new Map();

export function loadLibrary(name, path) {
    if (window[name]) return Promise.resolve(window[name]);
    if (!libraries.has(name)) {
        const task = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = path;
            script.onload = () => window[name] ? resolve(window[name]) : reject(new Error('라이브러리를 불러오지 못했습니다.'));
            script.onerror = () => reject(new Error('라이브러리를 불러오지 못했습니다.'));
            document.head.append(script);
        }).catch(error => {
            libraries.delete(name);
            throw error;
        });
        libraries.set(name, task);
    }
    return libraries.get(name);
}

function prepareImage(doc, target) {
    const view = doc.defaultView;
    target.classList.add('dashboard-export-capture');
    if (target.matches('details')) target.open = true;
    target.querySelectorAll('details').forEach(node => { node.open = true; });
    target.querySelectorAll('[data-image-tools], .spending-actions > div, input[type="password"], input[type="file"]').forEach(node => node.remove());
    for (const button of target.querySelectorAll('button')) {
        if (button.closest('td, th') && /[\p{L}\d]/u.test(button.textContent)) {
            const value = doc.createElement('span');
            value.textContent = button.textContent;
            button.replaceWith(value);
        } else {
            button.remove();
        }
    }
    for (const field of target.querySelectorAll('textarea')) {
        const text = doc.createElement('div');
        text.textContent = field.value;
        text.style.whiteSpace = 'pre-wrap';
        text.style.overflowWrap = 'anywhere';
        field.replaceWith(text);
    }
    for (const sticky of target.querySelectorAll('th, td, thead')) {
        if (view.getComputedStyle(sticky).position === 'sticky') sticky.style.position = 'static';
    }
    for (const node of [target, ...target.querySelectorAll('div')]) {
        const style = view.getComputedStyle(node);
        if (['auto', 'scroll', 'hidden'].includes(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
            node.style.height = 'auto';
            node.style.maxHeight = 'none';
        }
        if (['auto', 'scroll', 'hidden'].includes(style.overflowX) && node.scrollWidth > node.clientWidth + 1) {
            node.style.overflow = 'visible';
        }
    }
    const width = Math.max(target.offsetWidth, target.scrollWidth);
    target.style.width = `${width}px`;
    target.style.maxWidth = 'none';
    target.style.height = 'auto';
    target.style.maxHeight = 'none';
}

export async function captureImage(element) {
    const html2canvas = await loadLibrary('html2canvas', 'vendor/html2canvas-1.4.1.min.js');
    const doc = element.ownerDocument;
    if (doc.fonts) await doc.fonts.ready;
    if (!element.isConnected) throw new Error('화면이 바뀌었습니다. 다시 시도해 주세요.');
    for (const canvas of element.querySelectorAll('canvas')) doc.defaultView.Chart?.getChart?.(canvas)?.update('none');
    const background = doc.defaultView.getComputedStyle(doc.documentElement).getPropertyValue('--surface').trim() || '#ffffff';
    const image = await html2canvas(element, { backgroundColor: background, scale: 1.5, logging: false, onclone: prepareImage });
    try {
        return await new Promise((resolve, reject) => image.toBlob(blob => {
            if (blob) resolve(blob);
            else reject(new Error('JPG를 만들 수 없습니다. 블록 크기를 확인해 주세요.'));
        }, 'image/jpeg', 0.92));
    } finally {
        image.width = image.height = 0;
    }
}

export function downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
