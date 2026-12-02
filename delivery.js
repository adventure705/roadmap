(() => {
    const storageKey = 'roadmap_delivery_months_v1';
    let selectedMonth = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit'
    }).format(new Date());

    function movePeriod(months) {
        const [year, month] = selectedMonth.split('-').map(Number);
        const next = new Date(Date.UTC(year, month - 1 + months, 1));
        if (next.getUTCFullYear() < 1000 || next.getUTCFullYear() > 9999) return;
        selectedMonth = next.toISOString().slice(0, 7);
        refresh();
    }
    const status = document.getElementById('delivery-status');
    const table = document.getElementById('delivery-orders');
    const ranking = document.getElementById('delivery-ranking');
    const amountFormat = new Intl.NumberFormat('ko-KR');
    const money = amount => amountFormat.format(amount) + '원';

    function readMonths() {
        const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
        if (!saved || Array.isArray(saved) || typeof saved !== 'object') throw new Error('저장된 주문 파일 형식이 올바르지 않습니다.');
        return saved;
    }

    function validateMonths(input) {
        if (!input || Array.isArray(input) || typeof input !== 'object' || !Object.keys(input).length) {
            throw new Error('월별 주문 내역이 들어 있는 JSON 파일을 선택하세요.');
        }
        const result = {};
        for (const [key, orders] of Object.entries(input)) {
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key) || !Array.isArray(orders)) throw new Error('조회 월 형식이 올바르지 않습니다.');
            result[key] = orders.map(order => {
                const { date, store, amount, canceledAmount } = order ?? {};
                const parsed = new Date(date + 'T00:00:00Z');
                if (typeof date !== 'string' || !date.startsWith(key + '-') ||
                    !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date ||
                    typeof store !== 'string' || !store.trim() || !Number.isSafeInteger(amount) || amount < 0 ||
                    (canceledAmount !== undefined && (!Number.isSafeInteger(canceledAmount) || canceledAmount <= 0 || amount !== 0))) {
                    throw new Error(key + '에 유효하지 않은 주문이 있습니다.');
                }
                return canceledAmount === undefined ? { date, store: store.trim(), amount } : { date, store: store.trim(), amount, canceledAmount };
            }).sort((a, b) => b.date.localeCompare(a.date));
        }
        return result;
    }

    function render(months) {
        const [year, month] = selectedMonth.split('-').map(Number);
        document.getElementById('delivery-year').textContent = year + '년';
        document.getElementById('delivery-month').textContent = month + '월';
        document.getElementById('delivery-period').textContent = year + '년 ' + month + '월';
        const orders = months[selectedMonth] || [];
        table.replaceChildren();
        ranking.replaceChildren();
        const totals = new Map();
        let total = 0;
        for (const order of orders) {
            const row = document.createElement('tr');
            row.className = 'border-t border-white/10';
            const weekday = '일월화수목금토'[new Date(order.date + 'T00:00:00Z').getUTCDay()] + '요일';
            for (const value of [order.date, weekday, order.store, money(order.amount)]) {
                const cell = row.insertCell();
                cell.className = 'px-4 py-3';
                cell.textContent = value;
            }
            row.cells[0].classList.add('whitespace-nowrap');
            row.cells[1].classList.add('whitespace-nowrap');
            row.cells[3].classList.add('text-right', 'whitespace-nowrap', 'tabular-nums');
            if (order.canceledAmount) {
                const canceled = document.createElement('small');
                canceled.className = 'block text-slate-400';
                canceled.textContent = money(order.canceledAmount) + ' 취소';
                row.cells[3].append(canceled);
            }
            table.append(row);
            totals.set(order.store, (totals.get(order.store) || 0) + order.amount);
            total += order.amount;
        }
        const sorted = [...totals].filter(([, amount]) => amount > 0)
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
        for (const [index, [store, amount]] of sorted.entries()) {
            const item = document.createElement('li');
            item.className = 'delivery-rank';
            const label = document.createElement('span');
            const value = document.createElement('span');
            const bar = document.createElement('meter');
            label.textContent = (index + 1) + '위 ' + store;
            value.textContent = money(amount);
            bar.max = sorted[0][1];
            bar.value = amount;
            bar.setAttribute('aria-label', store + ' ' + money(amount));
            item.append(label, value, bar);
            ranking.append(item);
        }
        document.getElementById('delivery-empty').hidden = orders.length > 0;
        document.getElementById('delivery-no-spend').hidden = sorted.length > 0;
        document.getElementById('delivery-total').textContent = orders.length + '건 · ' + money(total);
    }

    document.querySelectorAll('[data-year-step], [data-month-step]').forEach(button => {
        const step = button.dataset.yearStep ? Number(button.dataset.yearStep) * 12 : Number(button.dataset.monthStep);
        button.addEventListener('click', () => movePeriod(step));
    });
    window.addEventListener('storage', event => {
        if (event.key === storageKey || event.key === null) refresh();
    });
    document.getElementById('delivery-import').addEventListener('change', async event => {
        const input = event.currentTarget;
        try {
            if (!input.files.length) return;
            const incoming = validateMonths(JSON.parse(await input.files[0].text()));
            const months = { ...readMonths(), ...incoming };
            localStorage.setItem(storageKey, JSON.stringify(months));
            selectedMonth = Object.keys(incoming).sort().at(-1);
            render(readMonths());
            const count = Object.values(incoming).reduce((sum, orders) => sum + orders.length, 0);
            status.textContent = Object.keys(incoming).length + '개월 · ' + count + '건을 저장했습니다.';
        } catch (error) {
            status.textContent = '가져오지 못했습니다. ' + error.message;
        } finally {
            input.value = '';
        }
    });
    function refresh() {
        try {
            render(readMonths());
        } catch (error) {
            render({});
            status.textContent = '주문 내역을 읽지 못했습니다. ' + error.message;
        }
    }

    refresh();
})();
