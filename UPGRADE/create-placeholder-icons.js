// Simple Node.js script to create placeholder icon files
// Run with: node UPGRADE/create-placeholder-icons.js

const fs = require('fs');
const path = require('path');

const iconsDir = path.join(__dirname, '../client/public/icons');
const sizes = [72, 96, 128, 144, 152, 192, 384, 512];

// Create icons directory if it doesn't exist
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// Create a simple SVG icon and convert to different sizes
const createSVGIcon = (size) => {
  return `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#3b82f6;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#2563eb;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${size * 0.15}" fill="url(#grad)"/>
  <text x="50%" y="50%" font-family="Arial" font-size="${size * 0.5}" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="middle">A</text>
  <text x="75%" y="75%" font-family="Arial" font-size="${size * 0.2}" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="middle">S</text>
</svg>`;
};

// Create placeholder icons
sizes.forEach(size => {
  const svgContent = createSVGIcon(size);
  const filename = path.join(iconsDir, `icon-${size}.png.svg`);
  fs.writeFileSync(filename, svgContent);
  console.log(`✅ Created placeholder: icon-${size}.png.svg`);
});

console.log('\n📝 Note: These are SVG placeholders.');
console.log('For production, convert to PNG using:');
console.log('1. Open UPGRADE/generate-icons.html in browser');
console.log('2. Download all icons');
console.log('3. Move to client/public/icons/\n');
