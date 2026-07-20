const { Jimp } = require('jimp');

Jimp.read('public/logo.png')
  .then(image => {
    // Crop uniform background around the logo
    image.autocrop({ tolerance: 0.05, cropOnlyFrames: false });
    return image.write('public/logo.png');
  })
  .then(() => {
    console.log('Logo cropped successfully.');
  })
  .catch(err => {
    console.error('Error cropping logo:', err);
  });
