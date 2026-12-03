// ===============================
// 0. Supabase 설정 (로그인 / 회원가입)
// ===============================
// Supabase 대시보드의 Project Settings -> API 화면에서 복사해 아래 따옴표 안에 붙여 넣으세요.
const SUPABASE_URL = 'https://amscnldhplbezklxqcdh.supabase.co';  // 예: 'https://abcdefg.supabase.co'  (Project URL)
const SUPABASE_KEY = 'sb_publishable_vUwecqshEqgv8eg0iyunow_L4C-hXKI';  // 예: 'sb_publishable_...'  (publishable 키만! secret 키는 절대 넣지 마세요)

// Supabase와 연결하는 도구의 이름은 db예요.
// (supabase라는 이름은 불러온 라이브러리가 이미 쓰고 있어서, 다른 이름인 db를 썼어요)
let db = null;
try {
  db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
} catch (error) {
  // 주소/키가 비어 있거나, 라이브러리를 못 불러오면 여기로 와요
  console.error('Supabase 연결 실패: SUPABASE_URL, SUPABASE_KEY를 확인해 주세요.', error);
}

// ===============================
// 1. 기본 설정
// ===============================
const THEME_KEY = 'ledger-theme'; // 선택한 화면 스타일(Aero/Luna)을 저장할 이름표
const CUSTOM_VALUE = '__custom__';  // '직접 입력' 선택지를 구분하는 값
const PAGE_SIZE = 10;               // 내역을 한 번에 보여줄 개수

// 카테고리 목록 (여기만 고치면 기본 카테고리를 바꿀 수 있어요)
const CATEGORIES = {
  expense: ['식비', '카페/간식', '교통', '쇼핑', '문화/여가', '통신/구독', '기타'],
  income: ['월급', '용돈', '아르바이트', '장학금', '기타']
};

// ===============================
// 2. 화면의 요소 가져오기
// ===============================
const monthPicker = document.getElementById('month-picker');
const totalIncomeEl = document.getElementById('total-income');
const totalExpenseEl = document.getElementById('total-expense');
const totalBalanceEl = document.getElementById('total-balance');

const form = document.getElementById('entry-form');
const typeRadios = document.querySelectorAll('input[name="type"]');
const dateInput = document.getElementById('date-input');
const categorySelect = document.getElementById('category-select');
const customCategoryInput = document.getElementById('custom-category-input');
const amountInput = document.getElementById('amount-input');
const memoInput = document.getElementById('memo-input');

const breakdownList = document.getElementById('breakdown-list');
const breakdownEmpty = document.getElementById('breakdown-empty');
const entryList = document.getElementById('entry-list');
const entryEmpty = document.getElementById('entry-empty');
const moreBtn = document.getElementById('more-btn');
const themeButtons = document.querySelectorAll('.theme-btn');

// 내역 수정에 쓰는 요소
const formTitle = document.getElementById('form-title');
const submitBtn = document.getElementById('submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

// 내역 펼치기 / 접기에 쓰는 요소
const entryBody = document.getElementById('entry-body');
const entryToggleBtn = document.getElementById('entry-toggle-btn');
const collapseBtn = document.getElementById('collapse-btn');

// 한꺼번에 지우기에 쓰는 요소
const deleteMonthBtn = document.getElementById('delete-month-btn');
const resetAllBtn = document.getElementById('reset-all-btn');

// 해외 결제 금액 환산에 쓰는 요소
const currencySelect = document.getElementById('currency-select');
const foreignAmountInput = document.getElementById('foreign-amount-input');
const convertBtn = document.getElementById('convert-btn');
const rateMessage = document.getElementById('rate-message');

// 로그인 / 회원가입에 쓰는 요소
const authScreen = document.getElementById('auth-screen');
const appScreen = document.getElementById('app-screen');
const authForm = document.getElementById('auth-form');
const authTitle = document.getElementById('auth-title');
const authEmail = document.getElementById('auth-email');
const authPassword = document.getElementById('auth-password');
const authSubmitBtn = document.getElementById('auth-submit-btn');
const authSwitchBtn = document.getElementById('auth-switch-btn');
const authMessage = document.getElementById('auth-message');
const logoutBtn = document.getElementById('logout-btn');

// 월별 남은 돈 / 초과 지출 막대그래프
const monthlyChart = document.getElementById('monthly-chart');
const monthlyEmpty = document.getElementById('monthly-empty');

// 수입 대비 지출 원그래프
const ratioChart = document.getElementById('ratio-chart');
const ratioPercent = document.getElementById('ratio-percent');
const ratioCaption = document.getElementById('ratio-caption');
const ratioExpense = document.getElementById('ratio-expense');
const ratioLeftDot = document.getElementById('ratio-left-dot');
const ratioLeftLabel = document.getElementById('ratio-left-label');
const ratioLeft = document.getElementById('ratio-left');
const ratioMessage = document.getElementById('ratio-message');

// ===============================
// 3. 데이터 저장/불러오기
// ===============================
// 내역의 추가/수정/삭제/불러오기는 모두 Supabase의 transactions 표를 써요. (6번 구역)
// 내역은 로그인한 뒤에 Supabase의 transactions 표에서 불러와서 여기에 담아요.
let items = [];
let editingId = null; // 지금 수정 중인 내역의 번호 (null이면 수정 중이 아니에요)
let visibleCount = PAGE_SIZE; // 지금 화면에 보여줄 내역 개수
let lastMonth = '';           // 직전에 보여준 달 (달이 바뀌었는지 확인용)

// ===============================
// 4. 도우미 함수들
// ===============================
function pad(n) {
  return String(n).padStart(2, '0');
}

function getTodayString() {
  const d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function formatWon(number) {
  return number.toLocaleString('ko-KR') + '원';
}

function getSelectedType() {
  return document.querySelector('input[name="type"]:checked').value;
}

// 수입/지출에 맞게 카테고리 선택지 채우기
// = 기본 카테고리 + 내가 직접 입력해서 쓴 카테고리 + '직접 입력'
function fillCategoryOptions() {
  const type = getSelectedType();
  const defaults = CATEGORIES[type];

  // 직접 입력해서 이미 사용한 카테고리 모으기 (중복 없이)
  const used = [];
  items.forEach(function (item) {
    if (item.type === type && !defaults.includes(item.category) && !used.includes(item.category)) {
      used.push(item.category);
    }
  });

  categorySelect.innerHTML = '';
  defaults.concat(used).forEach(function (name) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    categorySelect.appendChild(option);
  });

  const customOption = document.createElement('option');
  customOption.value = CUSTOM_VALUE;
  customOption.textContent = '✏️ 직접 입력';
  categorySelect.appendChild(customOption);

  toggleCustomInput();
}

// '직접 입력'을 골랐을 때만 입력칸 보여주기
function toggleCustomInput() {
  const isCustom = categorySelect.value === CUSTOM_VALUE;
  customCategoryInput.classList.toggle('hidden', !isCustom);
  if (!isCustom) {
    customCategoryInput.value = '';
  } else {
    customCategoryInput.focus();
  }
}

// ===============================
// 화면 스타일 바꾸기: Aero <-> Luna
// ===============================
function loadTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'luna' ? 'luna' : 'aero';
  } catch (error) {
    return 'aero';
  }
}

function applyTheme(theme) {
  // <html data-theme="luna"> 처럼 표시를 붙이면 style.css가 Luna 모양으로 바꿔 줘요
  document.documentElement.setAttribute('data-theme', theme);
  themeButtons.forEach(function (button) {
    button.classList.toggle('active', button.dataset.theme === theme);
  });
}

// ===============================
// 5. 화면 그리기
// ===============================
function render() {
  const month = monthPicker.value; // 예: "2026-11"

  // 다른 달로 바뀌면 다시 10개부터 보여주기
  if (month !== lastMonth) {
    visibleCount = PAGE_SIZE;
    lastMonth = month;
  }

  // 선택한 달의 내역만 골라서 최신순으로 정렬
  const monthItems = items
    .filter(function (item) { return item.date.startsWith(month); })
    .sort(function (a, b) {
      if (a.date === b.date) return b.id - a.id;
      return a.date < b.date ? 1 : -1;
    });

  renderSummary(monthItems);
  renderBreakdown(monthItems);
  renderList(monthItems);
  renderRatio(monthItems);
  renderMonthly();
}

function renderSummary(monthItems) {
  let income = 0;
  let expense = 0;

  monthItems.forEach(function (item) {
    if (item.type === 'income') income += item.amount;
    else expense += item.amount;
  });

  const balance = income - expense;

  totalIncomeEl.textContent = formatWon(income);
  totalExpenseEl.textContent = formatWon(expense);
  totalBalanceEl.textContent = formatWon(balance);
  totalBalanceEl.classList.toggle('negative', balance < 0);
}

function renderBreakdown(monthItems) {
  breakdownList.innerHTML = '';

  const expenses = monthItems.filter(function (item) { return item.type === 'expense'; });
  breakdownEmpty.classList.toggle('hidden', expenses.length > 0);

  // 카테고리별 합계 구하기
  const sums = {};
  let totalExpense = 0;
  expenses.forEach(function (item) {
    sums[item.category] = (sums[item.category] || 0) + item.amount;
    totalExpense += item.amount;
  });

  // 많이 쓴 순서대로 보여주기
  Object.keys(sums)
    .sort(function (a, b) { return sums[b] - sums[a]; })
    .forEach(function (category) {
      const percent = Math.round((sums[category] / totalExpense) * 100);

      const li = document.createElement('li');
      li.className = 'breakdown-item';

      const top = document.createElement('div');
      top.className = 'breakdown-top';

      const name = document.createElement('span');
      name.textContent = category;

      const value = document.createElement('span');
      value.textContent = formatWon(sums[category]);
      const percentEl = document.createElement('span');
      percentEl.className = 'percent';
      percentEl.textContent = percent + '%';
      value.appendChild(percentEl);

      top.appendChild(name);
      top.appendChild(value);

      const barBg = document.createElement('div');
      barBg.className = 'bar-bg';
      const barFill = document.createElement('div');
      barFill.className = 'bar-fill';
      barFill.style.width = percent + '%';
      barBg.appendChild(barFill);

      li.appendChild(top);
      li.appendChild(barBg);
      breakdownList.appendChild(li);
    });
}

function renderList(monthItems) {
  entryList.innerHTML = '';
  entryEmpty.classList.toggle('hidden', monthItems.length > 0);

  // 화면에는 visibleCount개(처음엔 10개)까지만 보여줘요.
  // 합계 계산은 전체 내역(monthItems)으로 하니까 금액은 그대로예요.
  const shownItems = monthItems.slice(0, visibleCount);
  const remaining = monthItems.length - shownItems.length;
  moreBtn.classList.toggle('hidden', remaining <= 0);
  moreBtn.textContent = '더 보기 (' + remaining + '개 남음)';

  // 10개보다 많이 펼쳐져 있을 때만 '처음 10개만 보기' 버튼을 보여줘요
  collapseBtn.classList.toggle('hidden', shownItems.length <= PAGE_SIZE);
  collapseBtn.textContent = '처음 ' + PAGE_SIZE + '개만 보기';

  shownItems.forEach(function (item) {
    const li = document.createElement('li');
    // 수정 중인 내역에는 'editing' 표시를 달아서 눈에 띄게 해요
    li.className = 'entry-item' + (item.id === editingId ? ' editing' : '');

    const info = document.createElement('div');
    info.className = 'entry-info';

    const title = document.createElement('div');
    title.className = 'entry-title';
    title.textContent = item.memo ? item.category + ' · ' + item.memo : item.category;

    const date = document.createElement('div');
    date.className = 'entry-date';
    date.textContent = item.date;

    info.appendChild(title);
    info.appendChild(date);

    const right = document.createElement('div');
    right.className = 'entry-right';

    const amount = document.createElement('span');
    amount.className = 'entry-amount ' + item.type;
    amount.textContent = (item.type === 'income' ? '+' : '-') + formatWon(item.amount);

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.type = 'button';
    deleteBtn.textContent = '✕';
    deleteBtn.setAttribute('aria-label', '삭제');
    deleteBtn.addEventListener('click', function () {
      deleteItem(item.id);
    });

    const editBtn = document.createElement('button');
    editBtn.className = 'edit-btn';
    editBtn.type = 'button';
    editBtn.textContent = '✎';
    editBtn.title = '수정';
    editBtn.setAttribute('aria-label', '수정');
    editBtn.addEventListener('click', function () {
      startEdit(item.id);
    });

    right.appendChild(amount);
    right.appendChild(editBtn);
    right.appendChild(deleteBtn);

    li.appendChild(info);
    li.appendChild(right);
    entryList.appendChild(li);
  });
}

// 수입 대비 지출 원그래프 그리기
function renderRatio(monthItems) {
  let income = 0;
  let expense = 0;

  monthItems.forEach(function (item) {
    if (item.type === 'income') income += item.amount;
    else expense += item.amount;
  });

  const RED = '#e25252';   // 지출 색
  const BLUE = '#4a9ae0';  // 남은 돈 색
  const GRAY = '#d5dfe8';  // 내역이 없을 때 색

  // 기본값으로 먼저 되돌려 놓기
  ratioExpense.textContent = formatWon(expense);
  ratioLeftDot.classList.remove('short');
  ratioLeftLabel.textContent = '남은 돈';

  if (income === 0 && expense === 0) {
    // 1) 내역이 아직 없을 때
    ratioChart.style.background = GRAY;
    ratioPercent.textContent = '-';
    ratioCaption.textContent = '내역 없음';
    ratioLeft.textContent = formatWon(0);
    ratioMessage.textContent = '이번 달 내역을 추가하면 수입 대비 지출 비율이 나와요.';
  } else if (income === 0) {
    // 2) 수입은 없고 지출만 있을 때 (비율을 계산할 수 없어요)
    ratioChart.style.background = RED;
    ratioPercent.textContent = '-';
    ratioCaption.textContent = '수입 없음';
    ratioLeft.textContent = formatWon(0);
    ratioMessage.textContent = '이번 달 수입이 없어서 비율을 계산할 수 없어요.';
  } else if (expense > income) {
    // 3) 수입보다 더 썼을 때
    const shortage = expense - income;
    ratioChart.style.background = RED;
    ratioPercent.textContent = Math.round((expense / income) * 100) + '%';
    ratioCaption.textContent = '수입 초과';
    ratioLeftDot.classList.add('short');
    ratioLeftLabel.textContent = '부족한 돈';
    ratioLeft.textContent = formatWon(shortage);
    ratioMessage.textContent = '수입보다 ' + formatWon(shortage) + ' 더 썼어요!';
  } else {
    // 4) 보통의 경우: 수입 중 지출이 차지하는 만큼 붉게 칠하기
    const left = income - expense;
    const percent = Math.round((expense / income) * 100);
    const deg = (expense / income) * 360; // 원은 360도
    ratioChart.style.background =
      'conic-gradient(' + RED + ' 0deg ' + deg + 'deg, ' + BLUE + ' ' + deg + 'deg 360deg)';
    ratioPercent.textContent = percent + '%';
    ratioCaption.textContent = '지출 비율';
    ratioLeft.textContent = formatWon(left);
    ratioMessage.textContent = '수입의 ' + percent + '%를 썼고, ' + formatWon(left) + '이 남았어요.';
  }
}

// 큰 금액을 짧게 줄여서 보여주기 (예: 125000 -> 12.5만)
function formatShort(number) {
  const abs = Math.abs(number);
  if (abs >= 100000000) return (abs / 100000000).toFixed(1).replace(/\.0$/, '') + '억';
  if (abs >= 10000) return (abs / 10000).toFixed(1).replace(/\.0$/, '') + '만';
  return abs.toLocaleString('ko-KR');
}

// 월별 수입 / 지출 막대그래프 그리기 (선택한 달을 포함한 최근 6개월)
function renderMonthly() {
  const MONTHS_TO_SHOW = 6;
  const base = monthPicker.value || getTodayString().slice(0, 7); // 예: "2026-11"
  const baseYear = Number(base.split('-')[0]);
  const baseMonth = Number(base.split('-')[1]);

  // 1) 최근 6개월 각각의 수입 합계와 지출 합계 계산하기
  const months = [];
  for (let i = MONTHS_TO_SHOW - 1; i >= 0; i--) {
    const d = new Date(baseYear, baseMonth - 1 - i, 1);
    const key = d.getFullYear() + '-' + pad(d.getMonth() + 1);

    let income = 0;  // 그 달의 수입 합계
    let expense = 0; // 그 달의 지출 합계
    let count = 0;   // 그 달의 내역 개수
    items.forEach(function (item) {
      if (item.date.startsWith(key)) {
        if (item.type === 'income') income += item.amount;
        else expense += item.amount;
        count++;
      }
    });

    months.push({
      key: key,
      label: pad(d.getFullYear() % 100) + '.' + pad(d.getMonth() + 1),
      income: income,
      expense: expense,
      count: count
    });
  }

  // 2) 수입, 지출을 통틀어 가장 큰 금액을 기준으로 막대 높이 정하기
  let maxValue = 0;
  months.forEach(function (m) {
    maxValue = Math.max(maxValue, m.income, m.expense);
  });

  // 3) 화면에 그리기
  monthlyChart.innerHTML = '';
  monthlyEmpty.classList.toggle('hidden', months.some(function (m) { return m.count > 0; }));

  months.forEach(function (m) {
    const col = document.createElement('div');
    col.className = 'month-col' + (m.key === base ? ' current' : '');
    col.title = m.key + ' 수입 ' + formatWon(m.income) + ' / 지출 ' + formatWon(m.expense);

    // 수입 막대와 지출 막대를 나란히 놓기
    const area = document.createElement('div');
    area.className = 'bar-area';
    area.appendChild(createMonthBar('income', m.income, maxValue));
    area.appendChild(createMonthBar('expense', m.expense, maxValue));

    const label = document.createElement('div');
    label.className = 'month-label';
    label.textContent = m.label;

    const incomeValue = document.createElement('div');
    incomeValue.className = 'month-value income';
    incomeValue.textContent = formatShort(m.income);

    const expenseValue = document.createElement('div');
    expenseValue.className = 'month-value expense';
    expenseValue.textContent = formatShort(m.expense);

    col.appendChild(area);
    col.appendChild(label);
    col.appendChild(incomeValue);
    col.appendChild(expenseValue);
    monthlyChart.appendChild(col);
  });
}

// 막대 하나 만들기 (kind: 'income' = 수입, 'expense' = 지출)
function createMonthBar(kind, value, maxValue) {
  const bar = document.createElement('div');
  bar.className = 'month-bar ' + kind;
  if (value > 0) {
    bar.style.height = (value / maxValue * 100) + '%'; // 가장 큰 금액이 100%
  } else {
    bar.classList.add('zero'); // 0원이면 막대를 숨겨요
  }
  return bar;
}

// ===============================
// 6. 추가 / 삭제
// ===============================
// ---------------------------------------------
// Supabase의 transactions 표에서 내역 불러오기 / 추가하기 / 고치기 / 지우기
// (RLS 덕분에 로그인한 '내' 내역만 오고, id와 user_id는 DB가 알아서 채워줘요)
// ---------------------------------------------

// 내 내역을 모두 불러와서 items에 담아요.
// 성공하면 true, 실패하면 오류 알림을 띄우고 false를 돌려줘요.
async function loadTransactions() {
  if (!db) return false;

  const ROWS_PER_REQUEST = 1000; // Supabase는 한 번에 최대 1000줄까지만 보내줘서 나눠서 불러와요
  let allRows = [];
  let start = 0;

  try {
    while (true) {
      const result = await db
        .from('transactions')
        .select('id, date, type, category, memo, amount')
        .order('id', { ascending: true })
        .range(start, start + ROWS_PER_REQUEST - 1);

      if (result.error) {
        alert('내역을 불러오지 못했어요: ' + result.error.message);
        return false;
      }

      allRows = allRows.concat(result.data);
      if (result.data.length < ROWS_PER_REQUEST) break; // 더 가져올 게 없으면 끝
      start += ROWS_PER_REQUEST;
    }
  } catch (error) {
    alert('내역을 불러오지 못했어요: ' + error.message);
    return false;
  }

  items = allRows;
  return true;
}

// 내역 한 줄을 transactions 표에 저장해요. 성공하면 true, 실패하면 오류 알림을 띄우고 false.
async function insertTransaction(entry) {
  if (!db) return false;

  try {
    // id와 user_id는 보내지 않아요. DB가 자동으로 채워줘요.
    const result = await db.from('transactions').insert({
      date: entry.date,
      type: entry.type,
      category: entry.category,
      amount: entry.amount,
      memo: entry.memo
    });

    if (result.error) {
      alert('내역을 저장하지 못했어요: ' + result.error.message);
      return false;
    }
    return true;
  } catch (error) {
    alert('내역을 저장하지 못했어요: ' + error.message);
    return false;
  }
}

// transactions 표에서 그 내역(id)의 줄을 새 값으로 고쳐요. 성공하면 true, 실패하면 오류 알림을 띄우고 false.
async function updateTransaction(id, entry) {
  if (!db) return false;

  try {
    const result = await db
      .from('transactions')
      .update({
        date: entry.date,
        type: entry.type,
        category: entry.category,
        amount: entry.amount,
        memo: entry.memo
      })
      .eq('id', id)      // id가 같은 줄만 고쳐요
      .select('id');     // 실제로 고쳐진 줄을 돌려받아요 (아무 줄도 안 고쳐졌는지 확인하려고요)

    if (result.error) {
      alert('내역을 고치지 못했어요: ' + result.error.message);
      return false;
    }
    if (!result.data || result.data.length === 0) {
      // 오류는 없는데 고쳐진 줄이 0개 -> 수정 권한/정책이 없을 때 이렇게 돼요
      alert('내역을 고치지 못했어요: 고칠 내역을 찾지 못했거나 수정 권한이 없어요. (수정용 SQL을 실행했는지 확인해 주세요)');
      return false;
    }
    return true;
  } catch (error) {
    alert('내역을 고치지 못했어요: ' + error.message);
    return false;
  }
}

// (async: 이 함수 안에서 await로 인터넷 요청의 결과를 기다릴 수 있어요)
async function addItem(event) {
  event.preventDefault(); // 폼을 제출할 때 페이지가 새로고침되는 것을 막아요

  const amount = Number(amountInput.value);
  if (!dateInput.value || !(amount > 0)) {
    alert('날짜와 금액(1원 이상)을 확인해 주세요.');
    return;
  }

  // 카테고리 정하기: '직접 입력'이면 입력칸의 글자를 사용
  let category = categorySelect.value;
  if (category === CUSTOM_VALUE) {
    category = customCategoryInput.value.trim();
    if (!category) {
      alert('카테고리 이름을 입력해 주세요.');
      customCategoryInput.focus();
      return;
    }
  }

  if (editingId !== null) {
    // 수정 모드: Supabase의 transactions 표에서 그 내역(id)을 고친 뒤, 내역을 다시 불러와요
    submitBtn.disabled = true; // 두 번 눌리지 않게 잠깐 막아요
    const updated = await updateTransaction(editingId, {
      type: getSelectedType(),
      date: dateInput.value,
      category: category,
      amount: Math.round(amount),
      memo: memoInput.value.trim()
    });
    if (!updated) {
      submitBtn.disabled = false;
      return; // 고치지 못했으면 입력한 값을 그대로 두고 멈춰요 (오류 알림은 이미 떴어요)
    }
    exitEditMode();
    await loadTransactions(); // 고친 결과를 반영해서 다시 불러오기
    submitBtn.disabled = false;
  } else {
    // 추가 모드: Supabase의 transactions 표에 저장한 뒤, 내역을 다시 불러와요
    submitBtn.disabled = true; // 두 번 눌리지 않게 잠깐 막아요
    const saved = await insertTransaction({
      type: getSelectedType(),
      date: dateInput.value,
      category: category,
      amount: Math.round(amount),
      memo: memoInput.value.trim()
    });
    if (!saved) {
      submitBtn.disabled = false;
      return; // 저장에 실패하면 입력한 값을 그대로 두고 멈춰요 (오류 알림은 이미 떴어요)
    }
    await loadTransactions(); // 방금 추가한 내역까지 포함해서 다시 불러오기
    submitBtn.disabled = false;
  }

  // 추가한 내역의 달로 화면을 맞춰서 바로 보이게 하기
  monthPicker.value = dateInput.value.slice(0, 7);

  // 새로 입력한 카테고리가 선택지에 생기도록 목록을 다시 만들고, 방금 쓴 카테고리를 선택해 두기
  fillCategoryOptions();
  categorySelect.value = category;
  toggleCustomInput();

  amountInput.value = '';
  memoInput.value = '';
  amountInput.focus();

  render();
}

// 수정 모드를 끝내고, 폼을 '내역 추가' 모양으로 되돌리기
function exitEditMode() {
  editingId = null;
  formTitle.textContent = '내역 추가';
  submitBtn.textContent = '추가하기';
  cancelEditBtn.classList.add('hidden');
}

// 수정 버튼을 눌렀을 때: 그 내역의 값을 위쪽 폼에 채워 넣고 '수정 모드'로 바꾸기
function startEdit(id) {
  const item = items.find(function (target) { return target.id === id; });
  if (!item) return;

  editingId = id;

  // 수입/지출 선택 -> 그에 맞는 카테고리 목록 만들기 -> 카테고리 선택
  document.querySelector('input[name="type"][value="' + item.type + '"]').checked = true;
  fillCategoryOptions();
  categorySelect.value = item.category;
  toggleCustomInput();

  dateInput.value = item.date;
  amountInput.value = item.amount;
  memoInput.value = item.memo;

  formTitle.textContent = '내역 수정';
  submitBtn.textContent = '수정 완료';
  cancelEditBtn.classList.remove('hidden');

  render(); // 수정 중인 내역에 표시를 달기 위해 목록을 다시 그려요
  form.scrollIntoView({ behavior: 'smooth', block: 'start' }); // 폼이 있는 곳으로 화면 이동
  amountInput.focus({ preventScroll: true });
}

// 수정 취소: 아무것도 바꾸지 않고 '내역 추가' 모양으로 되돌리기
function cancelEdit() {
  exitEditMode();
  amountInput.value = '';
  memoInput.value = '';
  dateInput.value = getTodayString();
  fillCategoryOptions();
  render();
}

// transactions 표에서 그 내역(id)의 줄을 지워요. 성공하면 true, 실패하면 오류 알림을 띄우고 false.
// (RLS 덕분에 내 내역만 지울 수 있어요)
async function deleteTransaction(id) {
  if (!db) return false;

  try {
    const result = await db.from('transactions').delete().eq('id', id); // id가 같은 줄만 지워요
    if (result.error) {
      alert('내역을 지우지 못했어요: ' + result.error.message);
      return false;
    }
    return true;
  } catch (error) {
    alert('내역을 지우지 못했어요: ' + error.message);
    return false;
  }
}

// 삭제 버튼을 눌렀을 때: DB에서 지운 뒤, 내역을 다시 불러와요
async function deleteItem(id) {
  const deleted = await deleteTransaction(id);
  if (!deleted) return; // 지우지 못했으면 아무것도 바꾸지 않고 멈춰요 (오류 알림은 이미 떴어요)

  await loadTransactions(); // 지운 결과를 반영해서 다시 불러오기

  if (id === editingId) {
    cancelEdit(); // 수정 중인 내역을 지웠다면 수정 모드도 끝내기 (목록도 다시 그려져요)
  } else {
    fillCategoryOptions(); // 안 쓰게 된 직접 입력 카테고리를 목록에서 정리
    render();
  }
}

// ---------------------------------------------
// 한꺼번에 지우기: 선택한 달 내역 삭제 / 전체 초기화
// ---------------------------------------------

// 선택한 달(예: '2026-12')의 내역을 transactions 표에서 모두 지워요.
async function deleteMonthTransactions(month) {
  if (!db) return false;

  // 그 달의 첫날(2026-12-01)과 다음 달 첫날(2027-01-01)을 구해요
  const parts = month.split('-');
  const firstDay = month + '-01';
  const nextDate = new Date(Number(parts[0]), Number(parts[1]), 1); // 다음 달 1일
  const nextFirstDay = nextDate.getFullYear() + '-' + pad(nextDate.getMonth() + 1) + '-01';

  try {
    const result = await db
      .from('transactions')
      .delete()
      .gte('date', firstDay)      // 그 달 첫날 이상 (같거나 크다)
      .lt('date', nextFirstDay);  // 다음 달 첫날 미만 (작다)

    if (result.error) {
      alert('내역을 지우지 못했어요: ' + result.error.message);
      return false;
    }
    return true;
  } catch (error) {
    alert('내역을 지우지 못했어요: ' + error.message);
    return false;
  }
}

// 내 내역을 transactions 표에서 전부 지워요. (RLS 덕분에 내 내역만 지워져요)
async function deleteAllTransactions() {
  if (!db) return false;

  try {
    // Supabase는 조건 없이 지우는 것을 막아 둬서, '모든 id(0보다 큰 번호)'라는 조건을 붙여요
    const result = await db.from('transactions').delete().gt('id', 0);

    if (result.error) {
      alert('내역을 지우지 못했어요: ' + result.error.message);
      return false;
    }
    return true;
  } catch (error) {
    alert('내역을 지우지 못했어요: ' + error.message);
    return false;
  }
}

// 지운 뒤: 내역을 다시 불러와서 화면을 새로 그려요
async function reloadAfterDelete() {
  await loadTransactions();

  const stillExists = items.some(function (item) { return item.id === editingId; });
  if (editingId !== null && !stillExists) {
    cancelEdit(); // 수정 중이던 내역이 지워졌다면 수정 모드도 끝내기 (목록도 다시 그려져요)
  } else {
    fillCategoryOptions(); // 안 쓰게 된 직접 입력 카테고리를 목록에서 정리
    render();
  }
}

// '선택한 달 내역 삭제' 버튼을 눌렀을 때
async function deleteMonthItems() {
  const month = monthPicker.value; // 예: "2026-12"
  if (!month) return;

  const count = items.filter(function (item) { return item.date.startsWith(month); }).length;
  if (count === 0) {
    alert(month + '에는 지울 내역이 없어요.');
    return;
  }

  if (!confirm(month + ' 내역 ' + count + '개를 모두 지울까요?\n지운 내역은 되돌릴 수 없어요.')) return;

  const deleted = await deleteMonthTransactions(month);
  if (!deleted) return; // 지우지 못했으면 아무것도 바꾸지 않고 멈춰요 (오류 알림은 이미 떴어요)

  await reloadAfterDelete();
}

// '전체 초기화' 버튼을 눌렀을 때 (실수로 지우지 않게 두 번 물어봐요)
async function resetAllItems() {
  if (items.length === 0) {
    alert('지울 내역이 없어요.');
    return;
  }

  if (!confirm('내 내역 전체 ' + items.length + '개를 모두 지울까요?\n지운 내역은 되돌릴 수 없어요.')) return;
  if (!confirm('정말 전부 지울까요? 마지막 확인이에요.')) return;

  const deleted = await deleteAllTransactions();
  if (!deleted) return;

  await reloadAfterDelete();
}

// ---------------------------------------------
// 해외 결제 금액을 원화로 바꾸기 (환율은 Frankfurter 사이트에서 가져와요)
// ---------------------------------------------

// 환율 안내 / 오류 문구 보여주기 (isError가 true면 빨간 글씨, 빈 글자면 숨기기)
function setRateMessage(text, isError) {
  rateMessage.textContent = text;
  rateMessage.style.color = isError ? '#c0280e' : '';
  rateMessage.classList.toggle('hidden', !text);
}

// '환율 적용' 버튼을 눌렀을 때
// (async/await: 인터넷으로 보낸 요청의 결과가 올 때까지 기다렸다가 다음 줄을 실행해요)
async function convertToWon() {
  // 1) 해외 금액 확인
  const raw = foreignAmountInput.value.trim();
  if (raw === '') {
    alert('해외 금액을 입력해주세요');
    foreignAmountInput.focus();
    return;
  }
  const foreignAmount = Number(raw);
  if (!(foreignAmount > 0)) {
    alert('0보다 큰 해외 금액을 입력해주세요');
    foreignAmountInput.focus();
    return;
  }

  // 2) 환율 가져오는 동안 버튼 잠그고 안내 문구 보여주기
  const currency = currencySelect.value; // 'USD', 'JPY', 'EUR' 중 하나
  convertBtn.disabled = true;
  setRateMessage('⏳ 환율을 가져오는 중...', false);

  try {
    // 3) 선택한 통화 1단위가 몇 원인지 물어보기 (예: base=USD -> rates.KRW)
    const response = await fetch(
      'https://api.frankfurter.dev/v1/latest?base=' + currency + '&symbols=KRW'
    );
    if (!response.ok) {
      throw new Error('응답 오류: ' + response.status); // 서버가 오류로 답한 경우
    }

    const data = await response.json();
    const rate = data.rates ? data.rates.KRW : undefined; // 1 USD = ? 원
    if (!(rate > 0)) {
      throw new Error('환율 정보가 없어요');
    }

    // 4) 원화로 계산(반올림)해서 금액칸에 넣고, 적용한 환율 보여주기
    amountInput.value = Math.round(foreignAmount * rate);
    setRateMessage(
      '1 ' + currency + ' = ' + rate.toLocaleString('ko-KR', { maximumFractionDigits: 4 }) +
      '원 (' + data.date + ' 기준)',
      false
    );
  } catch (error) {
    // 인터넷이 끊겼거나(fetch 실패), 서버 응답이 이상할 때
    setRateMessage('⚠️ 환율을 가져오지 못했어요. 금액을 직접 입력해주세요', true);
  } finally {
    convertBtn.disabled = false; // 성공하든 실패하든 버튼을 다시 누를 수 있게 해요
  }
}

// ===============================
// 7. 시작할 때 실행
// ===============================
typeRadios.forEach(function (radio) {
  radio.addEventListener('change', fillCategoryOptions);
});
categorySelect.addEventListener('change', toggleCustomInput);
form.addEventListener('submit', addItem);
cancelEditBtn.addEventListener('click', cancelEdit);
deleteMonthBtn.addEventListener('click', deleteMonthItems);
resetAllBtn.addEventListener('click', resetAllItems);

convertBtn.addEventListener('click', convertToWon);

// 해외 금액 칸에서 Enter를 누르면, 내역이 저장되지 않고 환율 적용이 실행되게 해요
foreignAmountInput.addEventListener('keydown', function (event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    convertToWon();
  }
});

// 내역을 추가/수정하려고 제출하면, 해외 금액 칸과 환율 안내도 비워요
form.addEventListener('submit', function () {
  foreignAmountInput.value = '';
  setRateMessage('', false);
});
monthPicker.addEventListener('change', render);
moreBtn.addEventListener('click', function () {
  visibleCount += PAGE_SIZE; // 누를 때마다 10개씩 더 보여주기
  render();
});

// 길게 펼쳐진 목록을 다시 처음 10개만 보이게 줄이기
collapseBtn.addEventListener('click', function () {
  visibleCount = PAGE_SIZE;
  render();
  // 목록이 짧아졌으니, 내역 창의 맨 위로 화면을 올려 줘요
  entryBody.closest('.panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// 내역 창 전체 접기 / 펼치기 (제목 줄의 버튼)
entryToggleBtn.addEventListener('click', function () {
  const willCollapse = !entryBody.classList.contains('hidden');
  entryBody.classList.toggle('hidden', willCollapse);
  entryToggleBtn.textContent = willCollapse ? '▼ 펼치기' : '▲ 접기';
  entryToggleBtn.setAttribute('aria-expanded', willCollapse ? 'false' : 'true');
});

themeButtons.forEach(function (button) {
  button.addEventListener('click', function () {
    const theme = button.dataset.theme;
    applyTheme(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      // 저장이 안 되어도 화면은 바뀌어요
    }
  });
});
applyTheme(loadTheme());

dateInput.value = getTodayString();
monthPicker.value = getTodayString().slice(0, 7);
fillCategoryOptions();
render();

// ===============================
// 8. 로그인 / 회원가입 (Supabase)
// ===============================
const CONNECT_ERROR_MESSAGE =
  'Supabase에 연결하지 못했어요. script.js 맨 위의 SUPABASE_URL, SUPABASE_KEY를 확인해 주세요.';

let authMode = 'login'; // 지금 화면이 'login'(로그인)인지 'signup'(회원가입)인지

// 안내/오류 문구 보여주기 (isError가 true면 빨간 글씨)
function setAuthMessage(text, isError) {
  authMessage.textContent = text;
  authMessage.style.color = isError ? '#c0280e' : '';
  authMessage.classList.toggle('hidden', !text);
}

// 로그인 화면 <-> 회원가입 화면 바꾸기
function setAuthMode(mode) {
  authMode = mode;
  const isLogin = mode === 'login';
  authTitle.textContent = isLogin ? '로그인' : '회원가입';
  authSubmitBtn.textContent = isLogin ? '로그인' : '회원가입';
  authSwitchBtn.textContent = isLogin ? '계정이 없나요? 회원가입' : '이미 계정이 있나요? 로그인';
  authPassword.autocomplete = isLogin ? 'current-password' : 'new-password';
  setAuthMessage('', false);
}

// 로그인 상태에 따라 보여줄 화면 고르기 (session이 있으면 로그인된 상태)
function showScreen(session) {
  const loggedIn = !!session;
  authScreen.classList.toggle('hidden', loggedIn);  // 로그인 전 화면
  appScreen.classList.toggle('hidden', !loggedIn);  // 가계부 화면
  if (loggedIn) {
    logoutBtn.title = session.user.email + ' (로그아웃)';
    authPassword.value = ''; // 비밀번호 칸은 비워 두기
  }
}

// Supabase가 영어로 주는 오류 문장을 한국어로 바꿔 주기
function translateAuthError(error) {
  const text = (error && error.message ? error.message : '').toLowerCase();
  if (text.includes('invalid login credentials')) return '이메일 또는 비밀번호가 맞지 않아요.';
  if (text.includes('email not confirmed')) return '이메일 인증이 아직 안 됐어요. 받은 메일의 링크를 먼저 눌러 주세요.';
  if (text.includes('already registered')) return '이미 가입된 이메일이에요. 로그인해 주세요.';
  if (text.includes('at least')) return '비밀번호가 너무 짧아요. 6자 이상으로 입력해 주세요.';
  if (text.includes('validate email')) return '이메일 형식이 올바르지 않아요.';
  if (text.includes('rate limit')) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
  return '문제가 생겼어요: ' + (error && error.message ? error.message : '알 수 없는 오류');
}

// 로그인 / 회원가입 버튼을 눌렀을 때
// (async/await: 인터넷으로 보낸 요청의 결과가 올 때까지 기다렸다가 다음 줄을 실행해요)
async function handleAuthSubmit(event) {
  event.preventDefault();

  if (!db) {
    setAuthMessage(CONNECT_ERROR_MESSAGE, true);
    return;
  }

  const email = authEmail.value.trim();
  const password = authPassword.value;

  authSubmitBtn.disabled = true; // 두 번 눌리지 않게 잠깐 막아요
  setAuthMessage('잠시만 기다려 주세요...', false);

  try {
    if (authMode === 'login') {
      // 로그인
      const result = await db.auth.signInWithPassword({ email: email, password: password });
      if (result.error) {
        setAuthMessage(translateAuthError(result.error), true);
      } else {
        setAuthMessage('', false); // 성공하면 아래 onAuthStateChange가 가계부 화면으로 바꿔 줘요
      }
    } else {
      // 회원가입
      const result = await db.auth.signUp({ email: email, password: password });
      const user = result.data ? result.data.user : null;
      if (result.error) {
        setAuthMessage(translateAuthError(result.error), true);
      } else if (result.data.session) {
        setAuthMessage('', false); // 이메일 확인 기능이 꺼져 있으면 가입과 동시에 로그인돼요
      } else if (user && user.identities && user.identities.length === 0) {
        setAuthMessage('이미 가입된 이메일이에요. 로그인해 주세요.', true);
      } else {
        setAuthMode('login');
        setAuthMessage('가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.', false);
      }
    }
  } catch (error) {
    setAuthMessage('인터넷 연결을 확인하고 다시 시도해 주세요.', true);
  } finally {
    authSubmitBtn.disabled = false;
  }
}

authForm.addEventListener('submit', handleAuthSubmit);

authSwitchBtn.addEventListener('click', function () {
  setAuthMode(authMode === 'login' ? 'signup' : 'login');
});

logoutBtn.addEventListener('click', async function () {
  if (db) await db.auth.signOut(); // 로그아웃하면 아래 onAuthStateChange가 로그인 화면으로 바꿔 줘요
});

setAuthMode('login');

// 내역을 마지막으로 불러온 사용자의 id를 기억해 둬요 (같은 사용자면 다시 불러오지 않으려고요)
let loadedUserId = null;

// 로그인 상태가 확인될 때마다 실행돼요 (session이 있으면 로그인된 상태)
function handleSession(session) {
  showScreen(session);

  if (session) {
    // 로그인 상태 알림은 여러 번 올 수 있어서, 같은 사용자면 한 번만 불러와요
    if (session.user.id !== loadedUserId) {
      loadedUserId = session.user.id;
      // 로그인 상태 알림 안에서 바로 Supabase를 부르면 멈출 수 있어서, 잠깐 뒤에 실행해요
      setTimeout(loadAndShowTransactions, 0);
    }
  } else {
    // 로그아웃: 화면의 내역을 비워요
    loadedUserId = null;
    items = [];
    cancelEdit(); // 수정 중이던 입력도 정리하고, 화면을 다시 그려요
  }
}

// 내 내역을 불러와서 화면에 보여주기
async function loadAndShowTransactions() {
  const ok = await loadTransactions();
  if (ok) {
    fillCategoryOptions(); // 불러온 내역에 있는 직접 입력 카테고리도 선택지에 넣어요
    render();
  }
}

if (db) {
  // 로그인 상태가 바뀔 때마다(로그인, 로그아웃 등) 알려 줘요
  db.auth.onAuthStateChange(function (event, session) {
    handleSession(session);
  });

  // 페이지를 열 때(새로고침 포함), 브라우저에 저장된 로그인 정보를 확인해요
  // -> Supabase가 로그인 정보를 브라우저에 알아서 저장해 두기 때문에 새로고침해도 로그인이 유지돼요
  db.auth.getSession().then(function (result) {
    handleSession(result.data.session);
  });
} else {
  // 연결 정보가 없으면 로그인 화면과 안내 문구만 보여줘요
  showScreen(null);
  setAuthMessage(CONNECT_ERROR_MESSAGE, true);
}