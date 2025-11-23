const fs = require('fs');
const path = require('path');

const assetsDir = path.join(__dirname, 'assets');
const requiredAssets = ['icon.png', 'splash.png', 'adaptive-icon.png', 'favicon.png'];

console.log('Verifying assets in:', assetsDir);

let hasError = false;

requiredAssets.forEach(file => {
    const filePath = path.join(assetsDir, file);
    if (!fs.existsSync(filePath)) {
        console.error(`❌ Missing: ${file}`);
        hasError = true;
        return;
    }

    try {
        const stats = fs.statSync(filePath);
        if (stats.size === 0) {
            console.error(`❌ Empty file: ${file}`);
            hasError = true;
            return;
        }

        // Check PNG header
        const fd = fs.openSync(filePath, 'r');
        const buffer = Buffer.alloc(8);
        fs.readSync(fd, buffer, 0, 8, 0);
        fs.closeSync(fd);

        const isPng = buffer.toString('hex') === '89504e470d0a1a0a';
        if (!isPng) {
            console.error(`❌ Invalid PNG header: ${file}`);
            hasError = true;
            return;
        }

        console.log(`✅ Valid: ${file} (${(stats.size / 1024).toFixed(2)} KB)`);

    } catch (err) {
        console.error(`❌ Error reading ${file}:`, err.message);
        hasError = true;
    }
});

if (hasError) {
    console.log('\n⚠️  Some assets are invalid or missing.');
    process.exit(1);
} else {
    console.log('\n✨ All assets passed basic integrity checks.');
}
