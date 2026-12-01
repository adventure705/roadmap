import { annualTabs, canExport, filenamePart, findImageBlocks, imageFilename, imageTabs } from './dashboard-image-blocks.js';
import { captureImage, downloadFile, loadLibrary } from './dashboard-image-capture.js';

const page = document.getElementById('dashboardImageExportScript')?.dataset.page;
const frames = new WeakMap();
window.getDashboardImageSnapshot = frame => frames.get(frame);

const periodOf = (year, month) => `${year}-${String(month + 1).padStart(2, '0')}`;

function pagePeriod() {
    const displayedYear = document.querySelector('#sheetYearDisplay, #dashboardYearDisplay, #currentYearDisplay, #yearDisplay')?.textContent;
    const year = Number(displayedYear?.match(/\d{4}/)?.[0]) || currentYear;
    return annualTabs.has(page) ? String(year) : periodOf(year, currentMonth);
}

function namedBlocks(doc, tab, period) {
    const used = new Set();
    return findImageBlocks(doc, tab).map(block => {
        const name = filenamePart(block.label);
        let index = 1;
        let filename;
        do { filename = imageFilename(period, imageTabs[tab][1], name, index++); }
        while (used.has(filename.toLowerCase()));
        used.add(filename.toLowerCase());
        return { ...block, filename };
    });
}

function createFrame(tab, snapshot) {
    const frame = document.createElement('iframe');
    frame.className = 'dashboard-image-frame';
    frame.dataset.dashboardImageFrame = '';
    frame.setAttribute('aria-hidden', 'true');
    frame.title = `${imageTabs[tab][1]} 이미지 내보내기`;
    frame.tabIndex = -1;
    frames.set(frame, snapshot);
    const loaded = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('탭을 불러오는 시간이 초과되었습니다.')), 35_000);
        frame.addEventListener('load', () => { clearTimeout(timeout); resolve(); }, { once: true });
    });
    frame.src = imageTabs[tab][0];
    document.body.append(frame);
    return { frame, loaded };
}

function exportViews(frame, tab, snapshot) {
    const view = frame.contentWindow;
    if (tab === 'tax' && typeof view.renderYearMemo === 'function') {
        view.currentYearMemoYear = snapshot.year;
        view.renderYearMemo();
    }
    if (tab === 'dashboard' && snapshot.fullMonth) {
        const field = frame.contentDocument.getElementById('spendingAnalysisFullMonth');
        field.checked = true;
        field.onchange?.();
    }
    if (typeof view.toggleFinancialDashboard === 'function' && frame.contentDocument.getElementById('financialDashboardView')) {
        return [() => view.toggleFinancialDashboard(false), () => view.toggleFinancialDashboard(true)];
    }
    if (tab === 'settlement') {
        return ['monthly', 'weekly', 'dashboard'].map(mode => async () => {
            view.toggleSettlementView(mode);
            await new Promise(resolve => view.requestAnimationFrame(resolve));
        }).concat(async () => {
            view.openTransactionManager();
            view.renderSettlementUI();
            await new Promise(resolve => setTimeout(resolve, 350));
        });
    }
    return [() => {}];
}

async function addTab(zip, tab, snapshot, failures) {
    const { frame, loaded } = createFrame(tab, snapshot);
    const folder = zip.folder(filenamePart(imageTabs[tab][1]));
    const seen = new Set();
    let count = 0;
    try {
        await loaded;
        const doc = frame.contentDocument;
        if (!canExport(doc, tab)) throw new Error('탭이 잠겨 있습니다.');
        for (const show of exportViews(frame, tab, snapshot)) {
            await show();
            for (const entry of namedBlocks(doc, tab, periodOf(snapshot.year, snapshot.month))) {
                if (seen.has(entry.filename)) continue;
                seen.add(entry.filename);
                try {
                    folder.file(entry.filename, await captureImage(entry.element));
                    count++;
                } catch (error) {
                    failures.push(`${entry.filename} · ${error.message}`);
                }
            }
        }
        if (!seen.size) throw new Error('다운로드할 블록이 없습니다.');
        return count;
    } finally {
        frames.delete(frame);
        frame.remove();
    }
}

function installZipControls(status) {
    const panel = document.createElement('details');
    panel.className = 'dashboard-image-options';
    panel.dataset.imageTools = '';
    panel.innerHTML = `<summary>대시보드 이미지 ZIP 다운로드</summary>
        <fieldset><legend>ZIP에 담을 탭</legend><div class="dashboard-image-tabs"></div></fieldset>
        <div class="dashboard-image-buttons"><button type="button" data-zip="selected">선택한 탭 ZIP</button>
        <button type="button" data-zip="all">전체 탭 ZIP</button></div>`;
    const tabs = panel.querySelector('.dashboard-image-tabs');
    for (const [key, [, label]] of Object.entries(imageTabs)) {
        const option = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = key;
        checkbox.checked = key === 'dashboard';
        option.append(checkbox, ` ${label}`);
        tabs.append(option);
    }
    for (const button of panel.querySelectorAll('[data-zip]')) {
        button.addEventListener('click', () => {
            const all = button.dataset.zip === 'all';
            const selected = all ? Object.keys(imageTabs) : Array.from(tabs.querySelectorAll('input:checked'), input => input.value);
            if (!selected.length) { status.textContent = 'ZIP에 담을 탭을 선택해 주세요.'; return; }
            runDownload(status, async () => {
                const snapshot = {
                    year: currentYear, month: currentMonth, data: JSON.stringify(roadmapData),
                    fullMonth: document.getElementById('spendingAnalysisFullMonth')?.checked,
                };
                const JSZip = await loadLibrary('JSZip', 'vendor/jszip-3.10.1.min.js');
                const zip = new JSZip();
                const failures = [];
                let count = 0;
                for (const [index, tab] of selected.entries()) {
                    status.textContent = `${index + 1}/${selected.length} · ${imageTabs[tab][1]} 이미지 준비 중`;
                    try { count += await addTab(zip, tab, snapshot, failures); }
                    catch (error) { failures.push(`${imageTabs[tab][1]} · ${error.message}`); }
                }
                if (!count) throw new Error(failures.join(' / ') || '다운로드할 이미지가 없습니다.');
                if (failures.length) zip.file('다운로드-누락-안내.txt', failures.join('\r\n'));
                const blob = await zip.generateAsync({ type: 'blob' });
                const filename = `${periodOf(snapshot.year, snapshot.month)}_${all ? '전체 탭' : '선택한 탭'}_월별 인증.zip`;
                downloadFile(blob, filename);
                return `JPG ${count}장 ZIP 다운로드 · ${filename}${failures.length ? ` · 누락 ${failures.length}건은 ZIP 안내 파일에서 확인` : ''}`;
            });
        });
    }
    status.before(panel);
}

let busy = false;
async function runDownload(status, action) {
    if (busy) return;
    busy = true;
    status.textContent = '이미지 준비 중…';
    try { status.textContent = await action(); }
    catch (error) { status.textContent = `다운로드 실패 · ${error.message}`; }
    finally { busy = false; }
}

function install() {
    const main = document.querySelector('body > main');
    if (!main || !imageTabs[page]) return;
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = 'dashboard-image-export.css';
    document.head.append(style);
    const status = document.createElement('p');
    status.className = 'dashboard-image-status';
    status.dataset.imageTools = '';
    status.setAttribute('role', 'status');
    const header = main.querySelector('header') || main.querySelector(':scope > section > div:first-child, :scope > div:first-child');
    header ? header.after(status) : main.prepend(status);
    if (page === 'dashboard') installZipControls(status);

    const refresh = () => {
        if (!canExport(document, page)) return;
        for (const { element, label } of findImageBlocks(document, page)) {
            if (element.querySelector(':scope > [data-image-tools], :scope > summary > [data-image-tools]')) continue;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'dashboard-image-button';
            button.dataset.imageTools = '';
            button.textContent = 'JPG 다운로드';
            button.setAttribute('aria-label', `${label} JPG 다운로드`);
            button.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                runDownload(status, async () => {
                    const selected = namedBlocks(document, page, pagePeriod()).find(entry => entry.element === element);
                    if (!selected) throw new Error('현재 블록을 다운로드할 수 없습니다.');
                    downloadFile(await captureImage(element), selected.filename);
                    return `JPG 다운로드 · ${selected.filename}`;
                });
            });
            if (element.matches('details')) element.querySelector('summary')?.append(button);
            else element.prepend(button);
        }
    };
    let timer;
    const observer = new MutationObserver(records => {
        if (records.some(record => record.target !== status)) {
            clearTimeout(timer);
            timer = setTimeout(refresh, 50);
        }
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    refresh();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
else install();
