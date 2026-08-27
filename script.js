// --- Setup ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- NEW: Get UI Elements ---
const instructionsOverlay = document.getElementById('instructions-overlay');
const startButton = document.getElementById('startButton');

// Set canvas dimensions
canvas.width = 800;
canvas.height = 600;

// --- Game Constants ---
const SHIP_SIZE = 30; // Height of the triangle
const SHIP_THRUST = 0.1; // Acceleration
const FRICTION = 0.99; // 1 = no friction, 0 = lots
const TURN_SPEED = 0.1; // Radians per frame
const ASTEROID_NUM = 5; // Starting number of asteroids
const ASTEROID_SIZE = 100; // Starting size in pixels
const ASTEROID_SPEED = 2.7; // Max starting speed
const ASTEROID_VERT = 10; // Number of vertices
const ASTEROID_JAG = 0.7; // Jaggedness (0 = none, 1 = lots)
const SHIP_INVULN_DUR = 3; // Invulnerability duration in seconds
const SHIP_BLINK_DUR = 0.1; // Blink duration in seconds
const SURVIVAL_GOAL = 30;
const MAX_LIVES = 3;

// --- Game State ---
let ship;
let asteroids = [];
let lives;
let isGameOver;
let hasWon;
let invulnerabilityTime;
let survivalTime;
let animationFrameId;
let isGameStarted = false;

// --- Input Handling ---
const keys = {
    ArrowUp: false,
    ArrowLeft: false,
    ArrowRight: false,
    " ": false // <-- FIX: Use the actual space character
};

document.addEventListener('keydown', (e) => {
    // <-- FIX: Removed the incorrect e.key re-assignment
    if (keys[e.key] !== undefined) {
        keys[e.key] = true;
    }
});

document.addEventListener('keyup', (e) => {
    // <-- FIX: Removed the incorrect e.key re-assignment
    if (keys[e.key] !== undefined) {
        keys[e.key] = false;
    }
});

// --- Utility Functions ---

function distBetweenPoints(x1, y1, x2, y2) {
    return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
}

function isColliding(obj1, obj2) {
    return distBetweenPoints(obj1.x, obj1.y, obj2.x, obj2.y) < obj1.radius + obj2.radius;
}

// --- Ship Functions ---

function newShip() {
    return {
        x: canvas.width / 2,
        y: canvas.height / 2,
        radius: SHIP_SIZE / 2,
        angle: 0, // Angle in radians (0 = facing right)
        vel: { x: 0, y: 0 }, // Velocity
        isThrusting: false,
        rotation: 0, // 0 = not turning, -1 = left, 1 = right
        blinkTime: Math.ceil(SHIP_BLINK_DUR * 60), // Blink time in frames
        blinkOn: true
    };
}

function drawShip() {
    // Handle blinking during invulnerability
    if (invulnerabilityTime > 0) {
        ship.blinkTime--;
        if (ship.blinkTime === 0) {
            ship.blinkTime = Math.ceil(SHIP_BLINK_DUR * 60);
            ship.blinkOn = !ship.blinkOn;
        }
    } else {
        ship.blinkOn = true;
    }

    if (!ship.blinkOn) {
        return; // Don't draw ship if blinking off
    }

    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    // Draw the triangular ship
    ctx.beginPath();
    ctx.moveTo(SHIP_SIZE / 2, 0); // Nose
    ctx.lineTo(-SHIP_SIZE / 2, -SHIP_SIZE / 3); // Rear left
    ctx.lineTo(-SHIP_SIZE / 2, SHIP_SIZE / 3); // Rear right
    ctx.closePath();
    ctx.stroke();

    // Draw thruster flame
    if (ship.isThrusting) {
        ctx.fillStyle = 'red';
        ctx.beginPath();
        ctx.moveTo(-SHIP_SIZE / 2 - 2, 0); // Start behind ship
        ctx.lineTo(-SHIP_SIZE / 2 - 12, -SHIP_SIZE / 6);
        ctx.lineTo(-SHIP_SIZE / 2 - 12, SHIP_SIZE / 6);
        ctx.closePath();
        ctx.fill();
    }
    
    ctx.restore();
}

function updateShip() {
    // 1. Handle Turning
    if (keys.ArrowLeft) ship.angle -= TURN_SPEED;
    if (keys.ArrowRight) ship.angle += TURN_SPEED;

    // 2. Handle Thrust
    ship.isThrusting = keys.ArrowUp;
    if (ship.isThrusting) {
        ship.vel.x += SHIP_THRUST * Math.cos(ship.angle);
        ship.vel.y += SHIP_THRUST * Math.sin(ship.angle);
    }

    // 3. Apply Friction
    ship.vel.x *= FRICTION;
    ship.vel.y *= FRICTION;

    // 4. Update Position
    ship.x += ship.vel.x;
    ship.y += ship.vel.y;

    // 5. Handle screen boundary loss
    const hitLeft = ship.x < -ship.radius;
    const hitRight = ship.x > canvas.width + ship.radius;
    const hitTop = ship.y < -ship.radius;
    const hitBottom = ship.y > canvas.height + ship.radius;

    if (hitLeft || hitRight || hitTop || hitBottom) {
        loseLifeFromBoundary();
        return;
    }

    // 6. Update invulnerability timer
    if (invulnerabilityTime > 0) {
        invulnerabilityTime -= 1 / 60;
    }
}

function loseLifeFromBoundary() {
    if (isGameOver) return;

    lives -= 1;

    if (lives <= 0) {
        isGameOver = true;
        hasWon = false;
        return;
    }

    ship = newShip();
    invulnerabilityTime = SHIP_INVULN_DUR;
}

function destroyShip() {
    if (isGameOver) return;
    if (invulnerabilityTime > 0) return;

    loseLifeFromBoundary();
}

// --- Asteroid Functions ---

function createAsteroid(x, y, size) {
    const asteroid = {
        x: x || Math.random() * canvas.width,
        y: y || Math.random() * canvas.height,
        vel: {
            x: (Math.random() * 2 - 1) * ASTEROID_SPEED,
            y: (Math.random() * 2 - 1) * ASTEROID_SPEED
        },
        radius: size / 2,
        size: size,
        angle: Math.random() * Math.PI * 2,
        vertices: []
    };

    // Create vertices
    for (let i = 0; i < ASTEROID_VERT; i++) {
        const angle = (i / ASTEROID_VERT) * Math.PI * 2;
        const radius = asteroid.radius * (1 + Math.random() * ASTEROID_JAG * 2 - ASTEROID_JAG);
        asteroid.vertices.push({
            x: radius * Math.cos(angle),
            y: radius * Math.sin(angle)
        });
    }
    return asteroid;
}

function createAsteroidBelt() {
    asteroids = [];
    for (let i = 0; i < ASTEROID_NUM; i++) {
        let x, y;
        do {
            x = Math.random() * canvas.width;
            y = Math.random() * canvas.height;
        } while (distBetweenPoints(ship.x, ship.y, x, y) < ASTEROID_SIZE * 2 + ship.radius); // Don't spawn on ship
        asteroids.push(createAsteroid(x, y, ASTEROID_SIZE));
    }
}

function updateAsteroids() {
    for (const asteroid of asteroids) {
        asteroid.x += asteroid.vel.x;
        asteroid.y += asteroid.vel.y;

        // Screen wrapping
        if (asteroid.x < 0 - asteroid.radius) asteroid.x = canvas.width + asteroid.radius;
        else if (asteroid.x > canvas.width + asteroid.radius) asteroid.x = 0 - asteroid.radius;
        if (asteroid.y < 0 - asteroid.radius) asteroid.y = canvas.height + asteroid.radius;
        else if (asteroid.y > canvas.height + asteroid.radius) asteroid.y = 0 - asteroid.radius;
    }
}

function drawAsteroids() {
    ctx.strokeStyle = 'slategrey';
    ctx.lineWidth = 2;
    for (const asteroid of asteroids) {
        ctx.save();
        ctx.translate(asteroid.x, asteroid.y);
        ctx.rotate(asteroid.angle);
        
        ctx.beginPath();
        ctx.moveTo(asteroid.vertices[0].x, asteroid.vertices[0].y);
        for (let j = 1; j < asteroid.vertices.length; j++) {
            ctx.lineTo(asteroid.vertices[j].x, asteroid.vertices[j].y);
        }
        ctx.closePath();
        ctx.stroke();
        
        ctx.restore();
    }
}

// --- Collision Detection ---

function checkCollisions() {
    if (invulnerabilityTime <= 0) {
        for (const asteroid of asteroids) {
            if (isColliding(ship, asteroid)) {
                destroyShip();
                break;
            }
        }
    }
}

// --- Game UI ---

function drawLifeIcon(x, y, active) {
    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = active ? '#ffffff' : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(-12, 2);
    ctx.lineTo(-18, -4);
    ctx.lineTo(-8, -18);
    ctx.lineTo(0, -10);
    ctx.lineTo(8, -18);
    ctx.lineTo(18, -4);
    ctx.lineTo(12, 2);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
}

function drawUI() {
    ctx.fillStyle = 'white';
    ctx.font = '24px Poppins';

    ctx.textAlign = 'left';
    ctx.fillText(`${Math.min(survivalTime, SURVIVAL_GOAL).toFixed(1)}/${SURVIVAL_GOAL.toFixed(0)}초`, 20, 30);

    ctx.textAlign = 'right';
    const lifeX = canvas.width - 20;
    const lifeY = 24;
    for (let i = 0; i < MAX_LIVES; i++) {
        const x = lifeX - i * 40;
        drawLifeIcon(x, lifeY, i < lives);
    }

    if (isGameOver) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = 'white';
        ctx.font = '50px Poppins';
        ctx.textAlign = 'center';

        const titleText = hasWon ? 'MISSION CLEAR' : 'GAME OVER';
        ctx.fillText(titleText, canvas.width / 2, canvas.height / 2 - 30);

        ctx.font = '20px Poppins';
        const subtitleText = hasWon ? '30초 생존 성공!' : `남은 목숨: ${lives}`;
        ctx.fillText(subtitleText, canvas.width / 2, canvas.height / 2 + 20);

        ctx.font = '16px Poppins';
        ctx.fillText('SPACE를 눌러 다시 시작', canvas.width / 2, canvas.height / 2 + 60);

        if (keys[" "]) {
            keys[" "] = false;
            resetToIntro();
            return;
        }
    }
}

// --- Game Loop ---

function newGame() {
    ship = newShip();
    lives = MAX_LIVES;
    survivalTime = 0;
    invulnerabilityTime = SHIP_INVULN_DUR;
    isGameOver = false;
    hasWon = false;
    isGameStarted = true;
    keys[" "] = false;
    createAsteroidBelt();
}

function gameLoop() {
    if (!isGameStarted) return;

    // Clear canvas
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!isGameOver) {
        updateShip();
        updateAsteroids();
        survivalTime += 1 / 60;
        checkCollisions();

        if (survivalTime >= SURVIVAL_GOAL) {
            isGameOver = true;
            hasWon = true;
        }

        drawShip();
        drawAsteroids();
    }

    drawUI();
    animationFrameId = requestAnimationFrame(gameLoop);
}

// --- Start Game ---
startButton.addEventListener('click', () => {
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
    }

    instructionsOverlay.style.display = 'none';
    canvas.style.display = 'block';
    newGame();
    gameLoop();
});

function resetToIntro() {
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
    }

    isGameStarted = false;
    instructionsOverlay.style.display = 'flex';
    canvas.style.display = 'none';
    isGameOver = true;
    hasWon = false;
    keys[" "] = false;
    ship = newShip();
    asteroids = [];
    lives = MAX_LIVES;
    survivalTime = 0;
    invulnerabilityTime = SHIP_INVULN_DUR;
}