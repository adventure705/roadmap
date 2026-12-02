(function (root) {
    'use strict';

    function fillNextSettlementBudget(years, categories, year, month, createYearData) {
        const { amountOf, categoryOf, monthOf } = root.settlementSpending;
        const next = new Date(Date.UTC(year, month + 1, 1));
        const targetYear = next.getUTCFullYear();
        const targetMonth = next.getUTCMonth();
        const result = { targetYear, targetMonth, monthsUsed: 0, filled: 0 };
        const totals = new Map(categories.filter(category => category !== '고정지출').map(category => [category, 0]));

        for (let offset = 0; offset < 6; offset++) {
            const date = new Date(Date.UTC(year, month - offset, 1));
            const sourceYear = date.getUTCFullYear();
            const sourceMonth = date.getUTCMonth();
            let hasRecords = false;
            for (const item of years[sourceYear]?.details?.settlement || []) {
                if (monthOf(item?.date, sourceYear) !== sourceMonth) continue;
                const amount = amountOf(item);
                if (!Number.isFinite(amount)) continue;
                hasRecords = true;
                const category = categoryOf(item);
                if (totals.has(category)) totals.set(category, totals.get(category) + amount);
            }
            if (hasRecords) result.monthsUsed++;
        }

        if (!result.monthsUsed) return result;
        const existing = years[targetYear]?.settlementData?.budgets?.[targetMonth] || {};
        const missing = [...totals].filter(([category]) => !Object.hasOwn(existing, category));
        if (!missing.length) return result;

        const yearData = years[targetYear] ||= createYearData();
        const settlement = yearData.settlementData ||= { rules: {} };
        settlement.budgets ||= Array.from({ length: 12 }, () => ({}));
        const suggestions = missing.map(([category, total]) => [category, Math.max(0, Math.round(total / result.monthsUsed))]);
        settlement.budgets[targetMonth] = { ...existing, ...Object.fromEntries(suggestions) };
        result.filled = missing.length;
        return result;
    }

    root.fillNextSettlementBudget = fillNextSettlementBudget;
})(typeof window !== 'undefined' ? window : globalThis);
