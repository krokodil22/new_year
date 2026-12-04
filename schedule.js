export const calendar = [
  {
    id: 1, date: '2026-12-29', color: '#f6dadc', icon: '✦',
    title: 'Создай новогоднюю открытку!',
    link: 'https://tetrika-learn.ru/new_year/card/',
    linkLabel: 'Перейти к созданию открытки',
    formats: ['png', 'gif'],
  },
  { id: 2, date: '2027-01-03', color: '#e6edc9', icon: '❋' },
  { id: 3, date: '2027-01-05', color: '#dbeaf5', icon: '❅' },
  { id: 'collection-1', date: '2027-01-06', color: '#f5e7bb', icon: '↓' },
  { id: 4, date: '2027-01-07', color: '#eee2f5', icon: '✧' },
  { id: 5, date: '2027-01-09', color: '#f7ddd0', icon: '❆' },
  { id: 'collection-2', date: '2027-01-10', color: '#f5e7bb', icon: '↓' },
];

export const defaultFormats = ['png', 'gif', 'jpg', 'jpeg', 'webp', 'txt', 'pdf', 'ppt', 'pptx', 'odp'];
export const moscowOpening = (date) => Date.parse(date + 'T10:00:00+03:00');
