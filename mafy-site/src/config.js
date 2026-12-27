// Everything brand-specific lives here. Replace the placeholders with the real product data.
export const BRAND = {
  product: 'The mafy frame',            // placeholder: real model name
  price: null,                          // e.g. '25 JOD'. null shows "Price on request"
  instagram: 'https://www.instagram.com/mafybrand',
};

// frame: product colour. Lenses are clear; add lens: '#hex' and tint: 0-1 for a sunglass version. bg: full-colour page. ink: text on bg. pale/dark: light page and its text.
// spots: second colour for a tortoise pattern. alpha: below 1 makes see-through acetate.
export const COLORS = [
  { id: 'milk', name: 'Milk', frame: '#ece8dc', bg: '#587a70', ink: '#f6fffb', pale: '#d3ddd7', dark: '#15332b' },
  { id: 'cherry', name: 'Cherry', frame: '#9c1428', bg: '#cf9189', ink: '#36060d', pale: '#f0dfda', dark: '#3d0a12' },
  { id: 'paprika', name: 'Paprika', frame: '#c2451a', bg: '#dd9f7c', ink: '#351104', pale: '#f3e2d6', dark: '#40170a' },
  { id: 'honey', name: 'Honey', frame: '#cc902a', bg: '#e3c283', ink: '#332205', pale: '#f4ead3', dark: '#3b2809' },
  { id: 'olive', name: 'Olive', frame: '#676c33', bg: '#b1b384', ink: '#1e2109', pale: '#e8e8d8', dark: '#272a10' },
  { id: 'pine', name: 'Pine', frame: '#1b5945', bg: '#86aa9a', ink: '#06231a', pale: '#dbe7e0', dark: '#0c3026' },
  { id: 'mist', name: 'Mist', frame: '#86abc4', bg: '#466679', ink: '#f4f9fc', pale: '#dce7ec', dark: '#12303f' },
  { id: 'cobalt', name: 'Cobalt', frame: '#213fae', bg: '#92a3d4', ink: '#0a1540', pale: '#e0e4f1', dark: '#101d52' },
  { id: 'lilac', name: 'Lilac', frame: '#a08dc6', bg: '#66578a', ink: '#f8f5ff', pale: '#e4deed', dark: '#2a2040' },
  { id: 'blush', name: 'Blush', frame: '#d8999b', bg: '#85494f', ink: '#fff5f3', pale: '#f1e2e0', dark: '#45191e' },
  { id: 'tortoise', name: 'Tortoise', frame: '#b0601f', spots: '#2a1007', bg: '#c9a27c', ink: '#2b1204', pale: '#efe4d6', dark: '#3a1a07' },
  { id: 'black', name: 'Black', frame: '#0c0c0e', bg: '#a09d98', ink: '#0a0a0c', pale: '#e5e3df', dark: '#121214' },
];
