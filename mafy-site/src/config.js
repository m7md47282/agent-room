// Everything brand-specific lives here. Replace the placeholders with the real product data.
export const BRAND = {
  product: 'The mafy frame',            // placeholder: real model name
  price: null,                          // e.g. '25 JOD'. null shows "Price on request"
  instagram: 'https://www.instagram.com/mafybrand',
};

// frame/lens: product colours. bg: full-colour page. ink: text on bg. pale/dark: light page and its text.
// spots: second colour for a tortoise pattern. alpha: below 1 makes see-through acetate.
export const COLORS = [
  { id: 'cherry',    name: 'Cherry',    frame: '#c4081f', lens: '#5a0614', bg: '#ef3340', ink: '#fff4f0', pale: '#ffdcd8', dark: '#4a0410' },
  { id: 'tangerine', name: 'Tangerine', frame: '#f4510b', lens: '#8a2a04', bg: '#ff8a3c', ink: '#3b1200', pale: '#ffe2cb', dark: '#4a1a02' },
  { id: 'butter',    name: 'Butter',    frame: '#f5c21d', lens: '#7a5200', bg: '#ffdb5c', ink: '#3a2700', pale: '#fff2c2', dark: '#443000' },
  { id: 'lime',      name: 'Lime',      frame: '#9bc915', lens: '#385206', bg: '#c5e64a', ink: '#202f00', pale: '#edf8c5', dark: '#293b02' },
  { id: 'mint',      name: 'Mint',      frame: '#35bd93', lens: '#0a4b3c', bg: '#86e0c0', ink: '#04291f', pale: '#d5f6ea', dark: '#06382b' },
  { id: 'sky',       name: 'Sky',       frame: '#4aa8ea', lens: '#0f3f6b', bg: '#8fd0fb', ink: '#04243f', pale: '#daf0ff', dark: '#073053' },
  { id: 'cobalt',    name: 'Cobalt',    frame: '#1230d6', lens: '#0a1254', bg: '#3558f5', ink: '#f2f5ff', pale: '#d9e0ff', dark: '#0a1660' },
  { id: 'lilac',     name: 'Lilac',     frame: '#9b7be8', lens: '#38206e', bg: '#c5b0f7', ink: '#1f0e47', pale: '#ebe3ff', dark: '#2a1360' },
  { id: 'bubblegum', name: 'Bubblegum', frame: '#f5589f', lens: '#7a1144', bg: '#ff9cc7', ink: '#470623', pale: '#ffe1ee', dark: '#560a2d' },
  { id: 'tortoise',  name: 'Tortoise',  frame: '#b8601c', spots: '#2a0f05', lens: '#4c2408', bg: '#d99a5b', ink: '#2b1204', pale: '#f6e2cb', dark: '#3a1a07' },
  { id: 'black',     name: 'Black',     frame: '#0b0b0d', lens: '#0c0c10', bg: '#8d8f96', ink: '#0a0a0c', pale: '#e3e3e6', dark: '#0d0d10' },
  { id: 'crystal',   name: 'Crystal',   frame: '#dbe9ee', alpha: .32, lens: '#5b7f8c', bg: '#a9c9d3', ink: '#0b2830', pale: '#e4f1f5', dark: '#103640' },
];
