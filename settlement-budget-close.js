function previewNextSettlementBudget() {
    if (!settlementBudgetPeriod) return;
    const { year, month } = settlementBudgetPeriod;
    const result = suggestNextSettlementBudget(roadmapData.years, roadmapData.categories.settlement, year, month);
    if (!result.monthsUsed) {
        document.getElementById('settlementBudgetCloseStatus').textContent = '최근 6개월에 지출 예정산 거래 내역이 없습니다.';
        return;
    }
    renderBudgetInputs(result.targetYear, result.targetMonth, result.budgets);
}
