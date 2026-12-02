(function (root) {
    'use strict';

    function suggestNextSettlementBudget(years, categories, year, month) {
        const { amountOf, categoryOf, monthOf } = root.settlementSpending;
        const next = new Date(Date.UTC(year, month + 1, 1));
        const targetYear = next.getUTCFullYear();
        const targetMonth = next.getUTCMonth();
        let monthsUsed = 0;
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
            if (hasRecords) monthsUsed++;
        }

        const existing = years[targetYear]?.settlementData?.budgets?.[targetMonth] || {};
        const estimates = monthsUsed ? [...totals].map(([category, total]) => [category, Math.max(0, Math.round(total / monthsUsed))]) : [];
        return { targetYear, targetMonth, monthsUsed, budgets: { ...Object.fromEntries(estimates), ...existing } };
    }

    root.suggestNextSettlementBudget = suggestNextSettlementBudget;
})(typeof window !== 'undefined' ? window : globalThis);
