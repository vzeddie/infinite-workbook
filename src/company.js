'use strict';

const Company = (() => {
  const sheets = ['Employees', 'Departments', 'Payroll', 'Clients'];
  const departments = ['Processing', 'Review'];
  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const people = [
    { name: 'Jo Rivera', title: 'Processor', wage: 18 },
    { name: 'Sam Patel', title: 'Reviewer', wage: 20 },
    { name: 'Alex Chen', title: 'Associate', wage: 18 },
  ];
  const hiringCost = 150;
  const offerTarget = offer => offer.target ?? 12;
  const weekday = day => weekdays[(day - 1) % 5];
  const week = day => Math.ceil(day / 5);
  const date = day => `Week ${week(day)} · ${weekday(day)}`;

  function mail(state, from, subject, body) {
    state.inbox.push({ from, subject, body, read: false });
  }

  function startDay(state) {
    if (state.day === 3 || (state.day > 5 && state.day % 5 === 1 && !state.contract)) {
      state.offer = { due: state.day + 1, delivered: 0, outcome: 'Open', target: 18 };
      mail(state, 'Lena · Whitlow Records', 'Two-day document review',
        `Can you deliver ${offerTarget(state.offer)} reviewed cases by ${date(state.offer.due)} close? We pay $56 per case and $200 for completing the batch on time. We can offer recurring work after that. Is nine cases a day workable for your team?`);
    }
    if (state.day === 6) {
      mail(state, 'Local Labor Office', 'Daily hours limit',
        'The daily limit is 8 worked hours per employee. Every excess hour incurs a $30 charge. Charges appear on Payroll as they accrue and settle on Friday.');
    }
    state.routine += (state.day === 3 || state.day === 4) ? 2 : [5, 6, 4, 6, 5][(state.day - 1) % 5];
    if (state.contract && state.day > state.offer.due) state.recurring += 4;
  }

  function create() {
    const state = {
      version: 1, mode: 'exl-company', day: 1, cash: 1400, staff: 2, contract: false,
      routine: 0, recurring: 0, offer: null, due: [0, 0, 0], penalties: 0, last: null, inbox: [],
      unlocks: ['sum', 'market'],
      cells: { Employees: { C2: departments[0], C3: departments[1], D2: '=$E$10', D3: '=$E$10', E10: '0' } },
    };
    mail(state, 'Nora · Office Services', 'Monday dispatch',
      'We have five cases to deliver today. Jo is assigned to Processing and Sam to Review. Their hours start at zero and both use E10. Enter 6 in E10 to schedule them, then select Dispatch. I’ll send a recap at close.');
    startDay(state);
    return state;
  }

  function canHire(state) {
    return state.contract && state.staff < people.length &&
      state.cash >= hiringCost + state.penalties + state.due.reduce((a, b) => a + b, 0);
  }

  function hire(state) {
    if (!canHire(state)) return false;
    state.cash -= hiringCost;
    state.staff++;
    Object.assign(state.cells.Employees, { C4: 'Processing', D4: '=$E$10' });
    return true;
  }

  function dispatchPlan(state, getValue) {
    return people.slice(0, state.staff).map((person, i) => {
      const row = i + 2;
      const assignment = String(getValue('C' + row)).trim().toLowerCase();
      const department = departments.find(name => name.toLowerCase() === assignment);
      const hours = getValue('D' + row);
      if (!department || typeof hours !== 'number' || !Number.isFinite(hours) || hours < 0 || hours > 12) {
        throw new Error(`${person.name}: enter Processing or Review and 0–12 hours.`);
      }
      return { department, hours: Math.round(hours * 100) / 100, wage: person.wage };
    });
  }

  function dayGoal(state) {
    const offer = state.offer;
    if (offer?.outcome === 'Open') {
      const cases = Math.ceil((offerTarget(offer) - offer.delivered) / Math.max(1, offer.due - state.day + 1));
      return { cases, label: 'Whitlow' };
    }
    return { cases: Math.min(6, state.routine + state.recurring), label: 'Deliveries' };
  }

  function preview(plan) {
    const assigned = name => plan.reduce((sum, row) => sum + (row.department === name ? row.hours : 0), 0);
    const processHours = assigned('Processing');
    const reviewHours = assigned('Review');
    return { processHours, reviewHours, capacity: Math.min(Math.floor(processHours), Math.floor(reviewHours * 2)) };
  }

  function closeDay(state, plan) {
    const day = state.day;
    const goal = dayGoal(state);
    const { processHours, reviewHours, capacity: plannedCapacity } = preview(plan);
    let capacity = plannedCapacity;
    const offer = state.offer;
    const special = offer?.outcome === 'Open' ? Math.min(capacity, offerTarget(offer) - offer.delivered) : 0;
    capacity -= special;
    const recurring = Math.min(state.recurring, capacity);
    capacity -= recurring;
    const routine = Math.min(state.routine, capacity);
    state.routine -= routine;
    state.recurring -= recurring;
    let bonus = 0;
    if (offer?.outcome === 'Open') {
      offer.delivered += special;
      if (offer.delivered === offerTarget(offer)) {
        offer.outcome = 'Awarded';
        state.contract = true;
        bonus = 200;
        mail(state, 'Lena · Whitlow Records', 'Recurring work confirmed',
          'The reviewed batch arrived on time. We will send four cases per workday beginning after the quoted deadline. Your completion bonus has posted. A new hire is available under Settings.');
      } else if (day === offer.due) {
        offer.outcome = 'Expired';
        mail(state, 'Lena · Whitlow Records', 'Batch deadline passed',
          'We received part of the batch and will pay for those cases. The remaining cases have been withdrawn.');
      }
    }
    const cases = special + recurring + routine;
    const revenue = special * 56 + recurring * 56 + routine * 64 + bonus;
    let wages = 0;
    let fines = 0;
    const worked = plan.map(({ department, hours, wage }, i) => {
      const pay = Math.round(hours * wage * 100) / 100;
      const fine = day >= 6 ? Math.round(Math.max(0, hours - 8) * 3000) / 100 : 0;
      state.due[i] += pay;
      wages += pay;
      fines += fine;
      return { department, hours, pay, fine };
    });
    state.penalties += fines;
    const friday = day % 5 === 0;
    const settlement = friday ? state.due.reduce((a, b) => a + b, 0) + state.penalties : 0;
    if (friday) {
      state.due.fill(0);
      state.penalties = 0;
      if (state.contract && !state.unlocks.includes('lookup')) state.unlocks.push('lookup');
    }
    state.cash += revenue - settlement;
    const goalDelivered = goal.label === 'Whitlow' ? special : cases;
    state.last = { day, goal: goal.cases, goalDelivered, worked, cases, processHours, reviewHours, revenue, wages, fines, settlement };
    mail(state, 'Nora · Office Services', `${date(day)} close`,
      [cases === 0 ? 'No cases delivered. Unfinished work carries forward where the client allows it.'
        : `${cases} reviewed cases delivered.`,
        `Day target (${goal.label}): ${goalDelivered}/${goal.cases}.`, `Revenue: $${revenue.toFixed(2)}. Wages accrued: $${wages.toFixed(2)}.`,
        `Hours-limit charges today: $${fines.toFixed(2)}.`,
        friday ? `Friday settlement: $${settlement.toFixed(2)}.` : '',
        friday && state.unlocks.includes('lookup') ? 'Payroll supports exact-match VLOOKUP. Try =VLOOKUP(A2,Employees!A2:F4,6,FALSE) in a spare Payroll cell.' : '',
      ].filter(Boolean).join('\n'));
    state.day++;
    startDay(state);
    return state.last;
  }

  function tables(state) {
    const toCells = rows => Object.fromEntries(rows.flatMap((row, i) =>
      row.flatMap((value, j) => value == null ? [] : [[String.fromCharCode(65 + j) + (i + 1), value]])));
    const last = state.last;
    const offer = state.offer;
    return {
      Employees: { ...toCells([
        ['Employee ID', 'Name', 'Department', 'Planned hours', 'Title', 'Hourly wage', 'Last hours'],
        ...people.slice(0, state.staff).map((p, i) =>
          [i + 1, p.name, null, null, p.title, p.wage, last?.worked[i]?.hours ?? 0]),
      ]), D10: 'Default hours' },
      Departments: toCells([
        ['Department', 'Cases / hour', 'Last shift hours', 'Last cases delivered'],
        ['Processing', 1, last?.processHours ?? 0, last?.cases ?? 0],
        ['Review', 2, last?.reviewHours ?? 0, last?.cases ?? 0],
      ]),
      Payroll: toCells([
        ['Employee ID', 'Employee', 'Last wages', 'Wages due Friday', 'Last hours fine'],
        ...people.slice(0, state.staff).map((p, i) =>
          [i + 1, p.name, last?.worked[i]?.pay ?? 0, state.due[i], last?.worked[i]?.fine ?? 0]),
        [],
        ['Cash', state.cash],
        ['Fines due Friday', state.penalties],
        ['Last settlement', last?.settlement ?? 0],
        ['Daily hours limit', state.day >= 6 ? 8 : 'Pending'],
      ]),
      Clients: toCells([
        ['Client', 'Cases open', 'Rate / case', 'Deadline', 'Delivered', 'Status'],
        ['Hawthorn Services', state.routine, 64, 'Rolling', null, 'Active'],
        ['Whitlow Records', offer?.outcome === 'Open' ? offerTarget(offer) - offer.delivered : 0, 56,
          offer ? date(offer.due) : '', offer?.delivered ?? 0, offer?.outcome ?? ''],
        ...(state.contract ? [['Whitlow · recurring', state.recurring, 56, 'Rolling', null, 'Active']] : []),
      ]),
    };
  }

  function valid(state) {
    const money = n => Number.isFinite(n);
    const whole = n => Number.isSafeInteger(n) && n >= 0;
    const record = value => value && typeof value === 'object' && !Array.isArray(value);
    return state?.mode === 'exl-company' && state.version === 1 && whole(state.day) && state.day > 0 &&
      [2, 3].includes(state.staff) && typeof state.contract === 'boolean' && money(state.cash) &&
      whole(state.routine) && whole(state.recurring) && money(state.penalties) && state.penalties >= 0 &&
      Array.isArray(state.due) && state.due.length === 3 && state.due.every(n => money(n) && n >= 0) &&
      record(state.cells) && record(state.cells.Employees) && Object.entries(state.cells).every(([sheet, cells]) =>
        sheets.includes(sheet) && record(cells) && Object.entries(cells).every(([address, value]) =>
          /^[A-Z](?:[1-9]|[1-9][0-9]|100)$/.test(address) && typeof value === 'string')) &&
      Array.isArray(state.unlocks) && state.unlocks.includes('sum') && state.unlocks.includes('market') &&
      Array.isArray(state.inbox) && state.inbox.every(m => m && typeof m.from === 'string' &&
        typeof m.subject === 'string' && typeof m.body === 'string' && typeof m.read === 'boolean') &&
      (state.offer === null || (record(state.offer) && whole(state.offer.due) && whole(state.offer.delivered) &&
        (state.offer.target == null || (whole(state.offer.target) && state.offer.target > 0)) && state.offer.delivered <= offerTarget(state.offer) && ['Open', 'Awarded', 'Expired'].includes(state.offer.outcome))) &&
      (state.last === null || (record(state.last) && Array.isArray(state.last.worked) &&
        state.last.worked.every(row => row && money(row.hours) && money(row.pay) && money(row.fine)) &&
        ['day', 'cases', 'processHours', 'reviewHours', 'revenue', 'wages', 'fines', 'settlement']
          .every(key => money(state.last[key]))));
  }

  return { sheets, create, canHire, hire, dispatchPlan, closeDay, dayGoal, preview, tables, valid, date };
})();

if (typeof module === 'object') module.exports = Company;
