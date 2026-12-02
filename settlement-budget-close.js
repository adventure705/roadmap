(function () {
    'use strict';

    const yearDisplay = document.getElementById('sheetYearDisplay');
    const monthDisplay = document.getElementById('sheetMonthDisplay');
    const status = document.getElementById('settlementBudgetCloseStatus');
    const closeButton = document.getElementById('settlementBudgetClose');

    const displayedPeriod = () => `${yearDisplay.textContent}-${monthDisplay.textContent}`;
    let period = displayedPeriod();
    const observer = new MutationObserver(() => {
        if (displayedPeriod() === period) return;
        period = displayedPeriod();
        status.textContent = '';
    });
    for (const display of [yearDisplay, monthDisplay]) observer.observe(display, { childList: true, subtree: true });

    closeButton.onclick = () => {
        const result = fillNextSettlementBudget(
            roadmapData.years, roadmapData.categories.settlement, currentYear, currentMonth, roadmapData.createYearData,
        );
        const target = `${result.targetYear}년 ${result.targetMonth + 1}월`;
        if (!result.monthsUsed) {
            status.textContent = '최근 6개월에 지출 예정산 거래 내역이 없습니다.';
            return;
        }
        if (!result.filled) {
            status.textContent = `${target} 예산은 이미 입력되어 있습니다.`;
            return;
        }
        saveData();
        status.textContent = `${target} 예산 초안 저장 · 최근 6개월 중 기록된 ${result.monthsUsed}개월 평균 · ${result.filled}개 항목`;
    };
})();
