import { canExport, filenamePart, findImageBlocks, imageFilename, imageTabs } from './dashboard-image-blocks.js';
import { captureImage, downloadFile, loadLibrary } from './dashboard-image-capture.js';

const frames = new WeakMap();
window.getDashboardImageSnapshot = frame => frames.get(frame);

const periodOf = (year, month) => `${year}-${String(month + 1).padStart(2, '0')}`;
const defaultSelectedTabs = new Set(['dashboard', 'roadmap', 'fixed', 'variable', 'cash', 'settlement', 'income']);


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
        if (field) {
            field.checked = true;
            field.onchange?.();
        }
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

function installZipControls() {
    const panel = document.querySelector('.dashboard-image-options');
    const status = panel.querySelector('.dashboard-image-status');
    const monthField = document.getElementById('imageExportMonth');
    monthField.value = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).format(new Date());
    const tabs = panel.querySelector('.dashboard-image-tabs');
    for (const [key, [, label]] of Object.entries(imageTabs)) {
        const option = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = key;
        checkbox.checked = defaultSelectedTabs.has(key);
        option.append(checkbox, ` ${label}`);
        tabs.append(option);
    }
    for (const button of panel.querySelectorAll('[data-select-tabs]')) {
        button.addEventListener('click', () => {
            const checked = button.dataset.selectTabs === 'all';
            for (const checkbox of tabs.querySelectorAll('input')) checkbox.checked = checked;
        });
    }
    for (const button of panel.querySelectorAll('[data-zip]')) {
        button.addEventListener('click', () => {
            if (!monthField.reportValidity()) return;
            const all = button.dataset.zip === 'all';
            const selected = all ? Object.keys(imageTabs) : Array.from(tabs.querySelectorAll('input:checked'), input => input.value);
            if (!selected.length) { status.textContent = 'ZIP에 담을 탭을 선택해 주세요.'; return; }
            runDownload(status, async () => {
                const [year, month] = monthField.value.split('-').map(Number);
                const snapshot = {
                    year, month: month - 1, data: JSON.stringify(roadmapData), fullMonth: true,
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

installZipControls();
