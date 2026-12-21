const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { readFile, saveFile } = require('./project-files');

function createPersonalStore(filename) {
  function load() {
    if (!fs.existsSync(filename)) return { memories: [], reminders: [] };
    const data = JSON.parse(readFile(filename).content);
    if (!Array.isArray(data.memories) || !Array.isArray(data.reminders)) throw new Error('Personal data file is invalid.');
    return data;
  }

  function persist(data) {
    saveFile(filename, JSON.stringify(data, null, 2));
  }

  function textValue(text) {
    if (typeof text !== 'string' || !text.trim() || text.length > 800) throw new Error('Enter text between 1 and 800 characters.');
    return text.trim();
  }

  return {
    list: load,
    remember(text) {
      text = textValue(text);
      const data = load();
      const existing = data.memories.find(memory => memory.text.toLowerCase() === text.toLowerCase());
      if (existing) return existing;
      if (data.memories.length >= 100) throw new Error('Memory is full. Forget an entry to add another.');
      const memory = { id: randomUUID(), text, createdAt: Date.now() };
      data.memories.push(memory);
      persist(data);
      return memory;
    },
    forget(id) {
      const data = load();
      const memory = data.memories.find(item => item.id === id);
      if (!memory) throw new Error('Memory not found.');
      data.memories = data.memories.filter(item => item.id !== id);
      persist(data);
      return memory;
    },
    remind(text, dueAt, now = Date.now()) {
      text = textValue(text);
      if (!Number.isFinite(dueAt) || dueAt <= now || dueAt - now > 366 * 86400000) throw new Error('Choose a future time within the next year.');
      const data = load();
      if (data.reminders.length >= 200) throw new Error('Reminder history is full. Remove a reminder to add another.');
      const reminder = { id: randomUUID(), text, dueAt, createdAt: now, notifiedAt: null, completedAt: null };
      data.reminders.push(reminder);
      persist(data);
      return reminder;
    },
    complete(id, now = Date.now()) {
      const data = load();
      const reminder = data.reminders.find(item => item.id === id);
      if (!reminder) throw new Error('Reminder not found.');
      reminder.completedAt ||= now;
      persist(data);
      return reminder;
    },
    removeReminder(id) {
      const data = load();
      const reminder = data.reminders.find(item => item.id === id);
      if (!reminder) throw new Error('Reminder not found.');
      data.reminders = data.reminders.filter(item => item.id !== id);
      persist(data);
      return reminder;
    },
    takeDue(now = Date.now()) {
      const data = load();
      const due = data.reminders.filter(item => !item.completedAt && !item.notifiedAt && item.dueAt <= now);
      if (due.length) {
        due.forEach(item => { item.notifiedAt = now; });
        persist(data);
      }
      return due;
    }
  };
}

function parseReminder(prompt, now = Date.now()) {
  const relative = prompt.match(/^remind me in (\d+(?:\.\d+)?)\s*(seconds?|minutes?|hours?|days?)\s+(?:to|about)\s+(.+)$/i);
  if (relative) {
    const units = { second: 1000, minute: 60000, hour: 3600000, day: 86400000 };
    const unit = relative[2].toLowerCase().replace(/s$/, '');
    return { text: relative[3], dueAt: now + Number(relative[1]) * units[unit] };
  }

  const absolute = prompt.match(/^remind me (?:(today|tomorrow)\s+)?at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+(?:to|about)\s+(.+)$/i);
  if (!absolute) return null;
  const [, day, hours, minutes = '0', meridiem, text] = absolute;
  let hour = Number(hours);
  const minute = Number(minutes);
  if (minute > 59 || hour > 23 || (meridiem && (hour < 1 || hour > 12))) throw new Error('Enter a valid reminder time.');
  if (meridiem) hour = hour % 12 + (meridiem.toLowerCase() === 'pm' ? 12 : 0);
  const date = new Date(now);
  if (day?.toLowerCase() === 'tomorrow') date.setDate(date.getDate() + 1);
  date.setHours(hour, minute, 0, 0);
  return { text, dueAt: date.getTime() };
}

module.exports = { createPersonalStore, parseReminder };
