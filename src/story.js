'use strict';

const storyCompany = typeof module === 'object' ? require('./company') : Company;

const ExlStory = (() => {
  function restore(state) {
    if (state.successfulDays == null) {
      // Early ExL saves recorded the day's result in Nora's close email.
      const closedDays = new Set();
      for (const message of state.inbox) {
        if (message.from !== 'Nora · Office Services') continue;
        const match = /^Day target \(.+\): ([0-9]+)\/([0-9]+)\.$/m.exec(message.body);
        if (match && Number(match[1]) > 0 && Number(match[1]) >= Number(match[2])) closedDays.add(message.subject);
      }
      state.successfulDays = closedDays.size;
    }
    state.midnight ??= null;
    return state;
  }

  function closeMidnight(state) {
    if (state.midnight !== 'pending') return false;
    state.midnight = 'closed';
    const recap = state.inbox.findLast(message =>
      message.from === 'Nora · Office Services' && message.subject === storyCompany.date(state.day - 1) + ' close');
    if (recap) {
      recap.body += '\n\nP.S. Our security cameras caught something moving around the office at midnight. ' +
        'We’ll request the building dispatch a pest control guy next week.';
      recap.read = false;
    }
    return true;
  }

  function midnightTables() {
    return {
      Employees: { A1: 'Employee ID', B1: 'Name', C1: 'Department', D1: 'Hours',
        A2: '000', B2: 'I. Voss', C2: 'Records', D2: -10 },
      Departments: { A1: 'Department', B1: 'Employee ID', C1: 'Completed hours',
        A2: 'Records', B2: '000', C2: -10 },
      Payroll: { A1: 'Employee ID', B1: 'Hours', C1: 'Wages paid',
        A2: '000', B2: -10, C2: 200 },
      Clients: { A1: 'Client', B1: 'Dispatch status', A2: 'Internal', B2: 'Accepted' },
    };
  }

  function afterDay(state) {
    const { day, goal, goalDelivered } = state.last;
    if (goalDelivered > 0 && goalDelivered >= goal) state.successfulDays++;
    if (day >= 9 && state.successfulDays >= 7 && state.midnight === null) state.midnight = 'pending';
  }

  function valid(state) {
    return (state.successfulDays == null ||
      (Number.isSafeInteger(state.successfulDays) && state.successfulDays >= 0 && state.successfulDays < state.day)) &&
      (state.midnight == null ||
        (['pending', 'closed'].includes(state.midnight) && state.day >= 10 && state.successfulDays >= 7));
  }

  const legacy = {
    sheets: state => state.story >= 3 ? ['Archive'] : [],
    cells: sheet => sheet === 'Archive' ? {A1:'MERIDIAN / RETENTION COPY',A3:'Prior operator',B3:'[redacted]',A5:'Reason for transfer',B5:'No response',A7:'Please do not acknowledge the second reviewer.',A9:'Your predecessor also balanced the ledger.'} : {},
    reviewer: state => state.story >= 2 ? '[unassigned]' : 'Internal controls',
    variance: state => state.story >= 2 && state.ticks % 7 === 0 ? 7 : 0,
    presence: state => state.story > 0 && state.story < 3 ? '● Anonymous reviewer' : '',
    visitor: (state, sheet, address) => state.story > 0 && state.story < 3 && sheet === 'Ledger' &&
      address === ['J6', 'I6', 'J7', 'I7'][state.ticks % 4] ? ' visitor' : '',
    afterPromotion(state, log) {
      if (state.level === 2) {
        state.story = 1;
        log('SYSTEM: Anonymous reviewer joined this workbook.');
      }
    },
    afterShift(state, has, log) {
      if (state.story === 1 && state.ticks % 5 === 0) {
        state.story = 2;
        log('Anonymous reviewer: Your figures are not the only figures.');
        state.cells.Ledger ??= {};
        state.cells.Ledger.J6 = '=1+1';
      }
      if (state.story === 2 && has('advanced')) {
        state.story = 3;
        log('Retention copy recovered. Access owner unknown.');
      }
    },
  };

  function view({ getState, getSelection, setSelection, save, render, renderGrid, renderTabs, syncEdit, setTables, dayLength }) {
    const duration = 30000;
    let scene = null;

    function clock() {
      const elapsed = scene.closing ? duration : performance.now() - scene.started;
      $('dayProgress').value = Math.min(elapsed, duration);
      return elapsed;
    }

    function begin() {
      scene = { started: performance.now(), inspections: 0, closing: false, selection: getSelection() };
      setSelection({ sheet: 'Employees', selected: 'B2' });
      if ($('inbox').open) $('inbox').close();
      document.body.classList.add('midnight');
      $('dayLabel').textContent = '12:00 AM';
      $('clockStart').textContent = '☾';
      $('clockEnd').textContent = '';
      $('dayProgress').max = duration;
      $('dayProgress').setAttribute('aria-label', 'Midnight progress');
      $('status').textContent = 'Read-only';
    }

    function finish() {
      scene.closing = true;
      closeMidnight(getState());
      save();
      document.body.classList.add('midnight-closing');
      $('status').textContent = 'Midnight closed';
      clock();
      setTimeout(() => {
        setSelection(scene.selection);
        scene = null;
        document.body.classList.remove('midnight', 'midnight-closing');
        $('clockStart').textContent = '☀';
        $('clockEnd').textContent = '◒';
        $('dayProgress').max = dayLength;
        $('dayProgress').setAttribute('aria-label', 'Workday progress');
        render();
      }, 650);
    }

    return {
      active: () => scene !== null,
      cellClass: (sheet, address) => scene && sheet === 'Employees' && address === 'B2' ? ' unfamiliar-name' : '',
      render() {
        if (!scene && getState().midnight === 'pending') begin();
        if (!scene) return false;
        setTables(midnightTables());
        renderTabs();
        clock();
        renderGrid();
        syncEdit();
        return true;
      },
      inspect() {
        if (scene && !scene.closing && ++scene.inspections >= 10) finish();
      },
      update() {
        if (!scene) return false;
        if (!scene.closing && clock() >= duration) finish();
        return true;
      },
    };
  }

  return { restore, afterDay, closeMidnight, valid, legacy, view };
})();

if (typeof module === 'object') module.exports = ExlStory;
