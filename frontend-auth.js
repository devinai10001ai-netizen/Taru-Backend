// Authentication System
let currentUser = null;
let authToken = null;

// DOM Elements
const authModal = document.getElementById('authModal');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const authToggle = document.getElementById('authToggle');
const authBtn = document.getElementById('authBtn');
const userProfile = document.getElementById('userProfile');
const userNameDisplay = document.getElementById('userNameDisplay');
const logoutBtn = document.getElementById('logoutBtn');
const certificatesSection = document.getElementById('certificatesSection');
const closeModal = document.querySelector('.close');

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    checkAuthStatus();
    setupEventListeners();
});

function setupEventListeners() {
    authBtn.addEventListener('click', showAuthModal);
    closeModal.addEventListener('click', hideAuthModal);
    authToggle.addEventListener('click', toggleAuthForms);
    logoutBtn.addEventListener('click', handleLogout);

    loginForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;
        handleLogin(email, password);
    });

    registerForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const formData = {
            name: document.getElementById('registerName').value,
            email: document.getElementById('registerEmail').value,
            password: document.getElementById('registerPassword').value,
            phone: document.getElementById('registerPhone').value,
            college: document.getElementById('registerCollege').value,
            year: document.getElementById('registerYear').value
        };
        handleRegistration(formData);
    });

    // Close modal when clicking outside
    window.addEventListener('click', function(e) {
        if (e.target === authModal) {
            hideAuthModal();
        }
    });
}

function checkAuthStatus() {
    const token = localStorage.getItem('authToken');
    const user = localStorage.getItem('currentUser');

    if (token && user) {
        authToken = token;
        currentUser = JSON.parse(user);
        updateUIForLoggedInUser();
    }
}

function updateUIForLoggedInUser() {
    authBtn.style.display = 'none';
    userProfile.style.display = 'block';
    userNameDisplay.textContent = currentUser.name;
    certificatesSection.style.display = 'block';
    loadUserCertificates();
}

function updateUIForLoggedOutUser() {
    authBtn.style.display = 'block';
    userProfile.style.display = 'none';
    certificatesSection.style.display = 'none';
}

function showAuthModal() {
    authModal.style.display = 'block';
}

function hideAuthModal() {
    authModal.style.display = 'none';
    loginForm.reset();
    registerForm.reset();
}

function toggleAuthForms() {
    if (loginForm.style.display === 'none') {
        loginForm.style.display = 'block';
        registerForm.style.display = 'none';
        authToggle.textContent = "Don't have an account? Register";
    } else {
        loginForm.style.display = 'none';
        registerForm.style.display = 'block';
        authToggle.textContent = 'Already have an account? Login';
    }
}

async function handleLogin(email, password) {
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password }),
        });

        const data = await response.json();

        if (response.ok) {
            authToken = data.token;
            currentUser = data.user;

            localStorage.setItem('authToken', authToken);
            localStorage.setItem('currentUser', JSON.stringify(currentUser));

            updateUIForLoggedInUser();
            hideAuthModal();
            showNotification('Login successful!', 'success');
        } else {
            showNotification(data.message, 'error');
        }
    } catch (error) {
        console.error('Login error:', error);
        showNotification('Login failed. Please try again.', 'error');
    }
}

async function handleRegistration(userData) {
    try {
        const response = await fetch('/api/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(userData),
        });

        const data = await response.json();

        if (response.ok) {
            showNotification('Registration successful! Please check your email.', 'success');
            toggleAuthForms();
        } else {
            showNotification(data.message, 'error');
        }
    } catch (error) {
        console.error('Registration error:', error);
        showNotification('Registration failed. Please try again.', 'error');
    }
}

async function loadUserCertificates() {
    try {
        const response = await fetch('/api/certificates', {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${authToken}`,
            },
        });

        if (response.ok) {
            const certificates = await response.json();
            displayCertificates(certificates);
        }
    } catch (error) {
        console.error('Error loading certificates:', error);
    }
}

function displayCertificates(certificates) {
    const certificatesContainer = document.getElementById('certificatesContainer');

    if (certificates.length === 0) {
        certificatesContainer.innerHTML = '<p style="color: white; text-align: center;">No certificates available yet.</p>';
        return;
    }

    certificatesContainer.innerHTML = certificates.map(cert => `
        <div class="certificate-card">
            <h3>${cert.eventName}</h3>
            <p style="color: white;">Certificate ID: ${cert.certificateId}</p>
            <p style="color: white;">Issued: ${new Date(cert.issueDate).toLocaleDateString()}</p>
            <button onclick="downloadCertificate('${cert.certificateId}')" class="download-btn">
                Download Certificate
            </button>
        </div>
    `).join('');
}

async function downloadCertificate(certificateId) {
    try {
        const response = await fetch(`/api/certificates/${certificateId}/download`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${authToken}`,
            },
        });

        if (response.ok) {
            showNotification('Certificate download started!', 'success');
        } else {
            showNotification('Failed to download certificate', 'error');
        }
    } catch (error) {
        console.error('Download error:', error);
        showNotification('Download failed. Please try again.', 'error');
    }
}

function handleLogout() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('currentUser');
    authToken = null;
    currentUser = null;
    updateUIForLoggedOutUser();
    showNotification('Logged out successfully', 'success');
}

function showNotification(message, type) {
    // Simple notification implementation
    alert(message);
}