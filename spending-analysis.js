(function (root) {
    'use strict';

    const { amountOf, buildDetails, categoryOf, monthOf } = root.settlementSpending;
    const empty = { total: 0, count: 0, average: null, paid: 0, refunds: 0, largest: null };

    function median(values) {
        if (!values.length) return null;
        const ordered = [...values].sort((a, b) => a - b);
        const middle = Math.floor(ordered.length / 2);
        return (ordered[middle] + ordered[Math.ceil(ordered.length / 2) - 1]) / 2;
    }

    function paymentStats(items) {
        const stats = { ...empty };
        for (const item of items) {
            stats.total += item.amount;
            if (item.amount < 0) stats.refunds -= item.amount;
            if (item.amount <= 0) continue;
            stats.count++;
            stats.paid += item.amount;
            if (!stats.largest || item.amount > stats.largest.amount) stats.largest = item;
        }
        if (stats.count) stats.average = stats.paid / stats.count;
        return stats;
    }

    function snapshot(years, year, month, day) {
        const date = new Date(Date.UTC(year, month, 1));
        const y = date.getUTCFullYear();
        const m = date.getUTCMonth();
        const transactions = (years[y]?.details?.settlement || []).filter(item => {
            return monthOf(item?.date, y) === m && Number.isFinite(amountOf(item));
        });
        if (!transactions.length) return null;

        const settlement = day == null ? transactions : transactions.filter(item => {
            const match = String(item.date).match(/^\d{4}-\d{2}-(\d{2})(?:$|[T ])/);
            return (match ? Number(match[1]) : new Date(item.date).getDate()) <= day;
        });
        const details = { settlement };
        const categories = new Map();
        const items = [];
        for (const category of new Set(settlement.map(categoryOf))) {
            const { rows } = buildDetails({ details }, y, m, category);
            const categoryItems = rows.flatMap(row => row.items);
            items.push(...categoryItems);
            categories.set(category, {
                stats: paymentStats(categoryItems),
                merchants: new Map(rows.map(row => [row.name, paymentStats(row.items)])),
            });
        }
        return { categories, stats: paymentStats(items) };
    }

    function compareMerchant(name, current, previous, history) {
        const past = history.map(period => period?.merchants.get(name));
        return {
            name,
            current: current?.merchants.get(name) || empty,
            previous: previous?.merchants.get(name) || empty,
            typical: median(past.map(stats => stats?.total ?? 0)),
            typicalCount: median(past.map(stats => stats?.count ?? 0)),
            typicalAverage: median(past.map(stats => stats?.average).filter(value => value != null)),
        };
    }

    function buildSpendingAnalysis(years, year, month, day = null) {
        const current = snapshot(years, year, month, day);
        const previous = snapshot(years, year, month - 1, day);
        const lastYear = snapshot(years, year - 1, month, day);
        const history = [previous];
        for (let offset = 2; offset <= 6; offset++) history.push(snapshot(years, year, month - offset, day));
        const recorded = history.filter(Boolean);
        const names = new Set([...(current?.categories.keys() || []), ...(previous?.categories.keys() || []),
            ...recorded.flatMap(period => [...period.categories.keys()])]);
        const categories = [];

        for (const name of names) {
            const now = current?.categories.get(name);
            const prior = previous?.categories.get(name);
            const past = recorded.map(period => period.categories.get(name));
            const stats = now?.stats || empty;
            const priorStats = prior?.stats || empty;
            const typical = median(past.map(period => period?.stats.total ?? 0));
            const typicalCount = median(past.map(period => period?.stats.count ?? 0));
            const typicalAverage = median(past.map(period => period?.stats.average).filter(value => value != null));
            if (!now && !prior && !typical) continue;

            const merchantNames = new Set([...(now?.merchants.keys() || []), ...(prior?.merchants.keys() || []),
                ...past.flatMap(period => [...(period?.merchants.keys() || [])])]);
            const merchants = [...merchantNames].map(merchant => compareMerchant(merchant, now, prior, past))
                .filter(row => row.current.count || row.current.refunds || row.previous.count || row.previous.refunds || row.typical)
                .sort((a, b) => b.current.paid - a.current.paid || b.previous.paid - a.previous.paid || a.name.localeCompare(b.name, 'ko'));
            categories.push({
                name, stats, priorStats, typical, typicalCount, typicalAverage, merchants,
                lastYear: lastYear ? (lastYear.categories.get(name)?.stats.total ?? 0) : null,
            });
        }

        categories.sort((a, b) => b.stats.total - a.stats.total || b.priorStats.total - a.priorStats.total || a.name.localeCompare(b.name, 'ko'));
        const overall = {
            stats: current?.stats || empty,
            priorStats: previous?.stats || empty,
            typical: median(recorded.map(period => period.stats.total)),
            typicalCount: median(recorded.map(period => period.stats.count)),
            typicalAverage: median(recorded.map(period => period.stats.average).filter(value => value != null)),
        };
        return { overall, categories, recordedMonths: recorded.length, hasCurrent: current !== null, hasPrevious: previous !== null };
    }

    root.buildSpendingAnalysis = buildSpendingAnalysis;
})(typeof window !== 'undefined' ? window : globalThis);
