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

function replaceField(doc, field) {
    const choice = field.matches('select');
    const text = doc.createElement('span');
    const style = doc.defaultView.getComputedStyle(field);
    const height = field.getBoundingClientRect().height;
    text.textContent = choice ? Array.from(field.selectedOptions, option => option.textContent).join(', ') : field.value;
    for (const property of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'color', 'textAlign', 'backgroundColor', 'padding']) {
        text.style[property] = style[property];
    }
    text.style.display = 'block';
    text.style.minHeight = `${height}px`;
    text.style.minWidth = '0';
    text.style.flex = '1 1 auto';
    if (field.matches('textarea') && !field.closest('table')) text.classList.add('dashboard-export-memo');
    text.style.lineHeight = '1.5';
    field.replaceWith(text);
}

function markMemoText(target) {
    if (target.closest('#memoContainer')) {
        target.querySelectorAll('p.whitespace-pre-wrap').forEach(note => note.classList.add('dashboard-export-memo'));
    }
    for (const table of target.querySelectorAll('table')) {
        const memoColumns = new Set();
        for (const row of table.tHead?.rows || []) {
            let column = 0;
            for (const cell of row.cells) {
                const label = cell.querySelector('textarea, input')?.value || cell.textContent;
                if (cell.colSpan === 1 && /^(메모|비고|참고\s*사항|노트)/.test(label.trim())) memoColumns.add(column);
                column += cell.colSpan;
            }
        }
        if (!memoColumns.size) continue;
        for (const body of table.tBodies) {
            for (const row of body.rows) {
                let column = 0;
                for (const cell of row.cells) {
                    if (cell.colSpan === 1 && memoColumns.has(column)) cell.classList.add('dashboard-export-memo');
                    column += cell.colSpan;
                }
            }
        }
    }
}

function prepareImage(doc, target, options) {
    const view = doc.defaultView;
    target.classList.add('dashboard-export-capture');
    const layout = doc.createElement('style');
    layout.textContent = `
        .dashboard-export-capture { box-sizing: border-box; max-width: none !important; max-height: none !important; }
        .dashboard-export-capture :is(table, tbody, thead, tr, td, th) { height: auto !important; max-height: none !important; }
        .dashboard-export-capture table { table-layout: auto !important; width: max-content !important; min-width: 100%; }
        .dashboard-export-capture :is(th, td, summary, p, h2, h3, h4, dt, dd, .truncate, [class*="line-clamp"]) {
            white-space: nowrap !important; overflow: visible !important;
            text-overflow: clip !important; -webkit-line-clamp: unset !important; line-height: 1.5;
        }
        .dashboard-export-capture :is(.dashboard-export-memo, .dashboard-export-memo *) {
            max-width: 36em; white-space: pre-wrap !important; overflow-wrap: anywhere;
        }
    `;
    doc.head.append(layout);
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
    markMemoText(target);
    for (const field of target.querySelectorAll('textarea, select, input:not([type]), input[type="text"], input[type="number"], input[type="date"], input[type="month"]')) {
        if (field.getClientRects().length) replaceField(doc, field);
    }
    for (const sticky of target.querySelectorAll('th, td, thead')) {
        if (view.getComputedStyle(sticky).position === 'sticky') sticky.style.position = 'static';
    }
    const scrollers = [];
    for (const node of [target, ...target.querySelectorAll('div, section, article, ul, summary')]) {
        const style = view.getComputedStyle(node);
        if (['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowY) && node.scrollHeight > node.clientHeight) {
            node.style.height = 'auto';
            node.style.maxHeight = 'none';
            node.style.overflow = 'visible';
        }
        if (['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX) && node.scrollWidth > node.clientWidth) {
            node.style.overflow = 'visible';
            scrollers.push(node);
        }
        node.scrollTop = node.scrollLeft = 0;
    }
    const left = target.getBoundingClientRect().left;
    const initialWidth = target.offsetWidth;
    const width = scrollers.reduce((extent, node) => Math.max(extent, node.getBoundingClientRect().left - left + node.scrollWidth), target.scrollWidth);
    target.style.width = `${Math.ceil(Math.max(initialWidth, width)) + 8}px`;
    target.style.height = 'auto';
    target.style.overflow = 'visible';
    const { width: actualWidth, height } = target.getBoundingClientRect();
    options.width = Math.ceil(Math.max(actualWidth, target.scrollWidth)) + 4;
    options.height = Math.ceil(Math.max(height, target.scrollHeight)) + 4;
    options.scale = Math.min(1.5, 16_000 / Math.max(options.width, options.height), Math.sqrt(24_000_000 / (options.width * options.height)));
}

export async function captureImage(element) {
    const html2canvas = await loadLibrary('html2canvas', 'vendor/html2canvas-1.4.1.min.js');
    const doc = element.ownerDocument;
    if (doc.fonts) await doc.fonts.ready;
    if (!element.isConnected) throw new Error('화면이 바뀌었습니다. 다시 시도해 주세요.');
    for (const canvas of element.querySelectorAll('canvas')) doc.defaultView.Chart?.getChart?.(canvas)?.update('none');
    const background = doc.defaultView.getComputedStyle(doc.documentElement).getPropertyValue('--surface').trim() || '#ffffff';
    const options = { backgroundColor: background, logging: false, onclone: (clone, target) => prepareImage(clone, target, options) };
    const image = await html2canvas(element, options);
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
