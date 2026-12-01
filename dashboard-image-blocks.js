const table = (selector, label, title) => ({ selector, label, title, container: 'table', panel: true });
const block = (selector, label, title) => ({ selector, label, title });
const memo = block('#memoContainer > div > div', '메모', 'span');
const sheet = label => table('#sheetBody', label);
const financial = summary => [summary, block('#financialStandardView', '기존 내역'), block('#financialDashboardView', '월별 지출 추이')].filter(Boolean);

export const annualTabs = new Set(['roadmap', 'installments', 'investment', 'business', 'tax', 'moneyPlan', 'management', 'memo']);

export const imageTabs = {
    dashboard: ['dashboard.html', '대시보드', [
        ...['net', 'rev', 'exp', 'rate'].map(id => ({ ...block(`#kpi-title-${id}`, '월간 요약'), panel: true, useOwnTitle: true })),
        { ...block('#comparisonChart', '카테고리별 지출 비교'), panel: true },
        block('#spendingOverviewTitle', '전체 소비 분석'),
        { ...block('#spendingCategories > details', '항목별 소비 분석'), category: true },
    ]],
    roadmap: ['roadmap.html', '단기 로드맵', [sheet('연간 계획표')]],
    fixed: ['fixed_expenses.html', '고정 지출', financial(block('#fixedSummaryContainer', '월간 고정 지출 요약'))],
    variable: ['variable_expenses.html', '변동 지출', financial()],
    cash: ['cash_expenses.html', '현금 지출', [sheet('현금 지출 내역')]],
    installments: ['installments.html', '할부', [sheet('월별 할부 내역'), block('#detailView', '할부 상세 내역', '#detailTitle')]],
    settlement: ['settlement.html', '지출 예정산', [
        block('#monthlyViewCanvas', '월간 지출 정산'), block('#weeklyViewCanvas', '주간 지출 정산'),
        block('#settlementDashboardView', '연간 지출 대시보드'), block('#transactionManagerModal > div', '상세 거래 내역'),
    ]],
    income: ['income.html', '총 수입', [block('#incomeSummaryContainer', '월간 수입 요약'), block('#financialStandardView', '기존 내역'), block('#financialDashboardView', '월별 수입 추이')]],
    investment: ['investment.html', '투자 수입', [table('#tableBlock1', '투자 수입 내역', '#titleBlock1'), table('#tableBlock2', '투자자별 내역', '#titleBlock2')]],
    business: ['business.html', '사업 수입', [sheet('사업 수입 내역'), block('#detailView', '사업 수입 상세 내역', '#detailTitle')]],
    other_income: ['other_income.html', '기타 수입', [sheet('기타 수입 내역')]],
    tax: ['tax.html', '세금 관리', [
        { ...block('#yearMemoInput', '연도별 메모'), panel: true },
        table('#tableBlock1', '세금 관리 내역', '#titleBlock1'), table('#tableBlock2', '대상별 세금 내역', '#titleBlock2'),
    ]],
    moneyPlan: ['money_plan.html', '머니 플랜', [table('#birthdayBody', '생일 일정'), table('#mainMoneyPlanTable', '연간 예산 및 일정')]],
    management: ['management.html', '정보 관리', [table('#tableBlock1', '정보 관리 목록', '#titleBlock1')]],
    memo: ['memo.html', '메모 관리', [
        block('#commonMemoList [data-id]', '공통 메모', 'input'), block('#yearlyMemoList [data-id]', '연도별 메모', 'input'),
        { ...block('#commonMemoList', '공통 메모'), emptyMemoList: true },
        { ...block('#yearlyMemoList', '연도별 메모'), emptyMemoList: true },
    ]],
};

const visible = node => node && node.getClientRects().length > 0;
const readTitle = node => (node?.value ?? node?.textContent ?? '').trim().replace(/^[📌📅]\s*/u, '');

export function canExport(doc, page) {
    return Boolean(imageTabs[page]) && !visible(doc.getElementById('globalLoginOverlay'));
}

export function findImageBlocks(doc, page) {
    if (!imageTabs[page] || !canExport(doc, page)) return [];
    const found = new Map();
    for (const rule of [...imageTabs[page][2], memo]) {
        for (const node of doc.querySelectorAll(rule.selector)) {
            if (rule.emptyMemoList && node.querySelector('[data-id]')) continue;
            const base = rule.container ? node.closest(rule.container) : node;
            const element = rule.emptyMemoList || node.id === 'spendingOverviewTitle' ? node.parentElement :
                rule.panel ? (base?.closest('.glass-panel') || base) : base;
            if (!visible(element) || found.has(element)) continue;
            const titleNode = rule.useOwnTitle ? node : rule.title && element.querySelector(rule.title);
            const title = rule.category ? node.dataset.category : readTitle(titleNode);
            const label = rule.category ? `${rule.label} ${title}` : title || rule.label;
            found.set(element, { element, label });
        }
    }
    return [...found.values()];
}

export function filenamePart(value) {
    return String(value).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim()
        .replace(/[. ]+$/g, '').slice(0, 56) || '이름 없음';
}

export function imageFilename(period, tab, blockName, index) {
    return `${period}_${filenamePart(tab)}_${filenamePart(blockName)}${index > 1 ? `_${index}` : ''}.jpg`;
}
