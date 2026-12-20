// App.js - Main application logic

document.addEventListener('DOMContentLoaded', () => {
  // Fetch settings from API
  fetch('/api/settings')
    .then(response => response.json())
    .then(data => {
      // Populate pricing and defaults
      document.getElementById('base-price').textContent = data.basePrice;
      document.getElementById('default-foil').textContent = data.defaultFoil;
    })
    .catch(error => console.error('Error fetching settings:', error));
});

// Lightbox functionality
let lightbox = document.getElementById('lightbox');
let lightboxImage = document.getElementById('lightbox-image');

function openLightbox(imageSrc) {
  lightboxImage.src = imageSrc;
  lightbox.style.display = 'flex';
}

function closeLightbox() {
  lightbox.style.display = 'none';
}

// Foil selection handler
function selectFoil(foilType) {
  document.querySelectorAll('.foil-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  document.getElementById(foilType).classList.add('active');
}