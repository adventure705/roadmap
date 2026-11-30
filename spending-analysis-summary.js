(function (root) {
    'use strict';

    const format = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });
    const won = value => value == null ? '—' : `${format.format(Math.round(value))}원`;
    const count = value => value == null ? '—' : `${format.format(value)}회`;
    const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

    function change(value) {
        if (value == null) return '자료 없음';
        if (!value) return '0원';
        const style = value > 0 ? 'increase' : 'decrease';
        return `<span class="spending-${style}">${value > 0 ? '+' : '−'}${won(Math.abs(value))}</span>`;
    }

    const periods = { current: '이번 달', previous: '전월', typical: '평소' };
    const periodLabel = key => `<span class="spending-period spending-${key}">${periods[key]}</span>`;
    const comparisonLine = (current, previous, typical) => `<span class="spending-comparisons">${[
        ['current', current], ['previous', previous], ['typical', typical],
    ].map(([key, value]) => `<span>${periodLabel(key)} ${value}</span>`).join('')}</span>`;

    const iconLabel = (icon, label) => `<span class="spending-icon" aria-hidden="true">${icon}</span>${label}`;
    const metric = (icon, label, value) => `<div><dt class="text-sm text-gray-400">${iconLabel(icon, label)}</dt><dd class="font-semibold">${value}</dd></div>`;

    function renderSummary({ overall, categories, hasPrevious }) {
        const { stats, priorStats, typical, typicalCount, typicalAverage } = overall;
        const previousChange = hasPrevious ? stats.total - priorStats.total : null;
        const typicalChange = typical == null ? null : stats.total - typical;
        const top = categories.find(category => category.stats.total > 0);
        const baseline = hasPrevious ? '전월' : '평소';
        const changes = categories.map(category => ({
            name: category.name,
            value: category.stats.total - (hasPrevious ? category.priorStats.total : category.typical),
        })).sort((a, b) => b.value - a.value);
        const increase = changes.find(category => category.value > 0);
        const decrease = changes.at(-1);
        const hasBaseline = hasPrevious || typical != null;
        const movement = row => `${escapeHTML(row.name)} · ${change(row.value)}`;
        const compare = (current, prior, usual, formatValue) => comparisonLine(formatValue(current), formatValue(hasPrevious ? prior : null), formatValue(usual));

        return `<section class="spending-overview mt-4 rounded-xl border p-4" aria-labelledby="spendingOverviewTitle">
            <h4 id="spendingOverviewTitle" class="font-semibold">전체 소비 분석</h4>
            <dl class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                ${metric('💳', '전체 카드 지출', compare(stats.total, priorStats.total, typical, won))}
                ${metric('📊', '지출 변화', `${periodLabel('previous')} ${change(previousChange)} · ${periodLabel('typical')} ${change(typicalChange)}`)}
                ${metric('🛍️', '가장 많이 쓴 항목', top ? `${escapeHTML(top.name)} · ${won(top.stats.total)}` : '지출 없음')}
                ${metric('📈', `${baseline} 대비 증가폭 1위`, !hasBaseline ? '비교 자료 없음' : increase ? movement(increase) : '증가한 항목 없음')}
                ${metric('📉', `${baseline} 대비 감소폭 1위`, !hasBaseline ? '비교 자료 없음' : decrease?.value < 0 ? movement(decrease) : '감소한 항목 없음')}
                ${metric('🧾', '전체 결제 횟수', compare(stats.count, priorStats.count, typicalCount, count))}
                ${metric('🏷️', '한 건당 결제액', compare(stats.average, priorStats.average, typicalAverage, won))}
            </dl>
        </section>`;
    }

    root.spendingAnalysisDisplay = { won, count, change, escapeHTML, metric, iconLabel, comparisonLine, periodLabel, renderSummary };
})(typeof window !== 'undefined' ? window : globalThis);
