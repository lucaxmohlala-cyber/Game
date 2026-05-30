const WIDTH = 8;
const CANDY_TYPES = ['color-heart', 'color-drop', 'color-star', 'color-diamond', 'color-grape'];
const boardElement = document.getElementById('board');

let board = [];
let score = 0;
let movesLeft = 25;
let isGameOver = false;
let isProcessingLoops = false; // Prevents dragging items mid-chain reactions
let cascadeCount = 0; // Tracks consecutive combos

let candyIdDragged, candyIdReplaced;
let typeDragged, typeReplaced;

function startGame() {
    document.getElementById('menu-screen').classList.add('hidden');
    initBoard();
}

function initBoard() {
    boardElement.innerHTML = '';
    board = [];
    score = 0;
    movesLeft = 25;
    isGameOver = false;
    cascadeCount = 0;
    
    document.getElementById('score').innerText = score;
    document.getElementById('moves').innerText = movesLeft;

    for (let i = 0; i < WIDTH * WIDTH; i++) {
        let randType = CANDY_TYPES[Math.floor(Math.random() * CANDY_TYPES.length)];
        const candy = document.createElement('div');
        candy.className = `candy ${randType}`;
        candy.setAttribute('id', i);
        candy.setAttribute('draggable', true);
        
        candy.addEventListener('dragstart', dragStart);
        candy.addEventListener('dragover', (e) => e.preventDefault());
        candy.addEventListener('drop', dragDrop);

        boardElement.appendChild(candy);
        board.push(candy);
    }
    
    // Smooth clean sweep to drop matches born out of generation layout
    setTimeout(() => suppressInitialMatches(), 200);
}

function suppressInitialMatches() {
    let matchesDetected = scanAndExecuteMatches(true);
    if (matchesDetected) {
        setTimeout(() => suppressInitialMatches(), 250);
    } else {
        score = 0;
        document.getElementById('score').innerText = score;
    }
}

function dragStart() {
    if (isGameOver || isProcessingLoops) return;
    typeDragged = this.className;
    candyIdDragged = parseInt(this.id);
}

function dragDrop() {
    if (isGameOver || isProcessingLoops) return;

    typeReplaced = this.className;
    candyIdReplaced = parseInt(this.id);

    const validMoves = [
        candyIdDragged - 1, candyIdDragged + 1,
        candyIdDragged - WIDTH, candyIdDragged + WIDTH
    ];

    if (validMoves.includes(candyIdReplaced)) {
        isProcessingLoops = true;

        const isDraggedBomb = board[candyIdDragged].classList.contains('color-bomb');
        const isReplacedBomb = board[candyIdReplaced].classList.contains('color-bomb');

        if (isDraggedBomb || isReplacedBomb) {
            let targetColor = isDraggedBomb ? typeReplaced.split(' ')[1] : typeDragged.split(' ')[1];
            if (isDraggedBomb && isReplacedBomb) targetColor = CANDY_TYPES[0];
            
            executeColorBomb(isDraggedBomb ? candyIdDragged : candyIdReplaced, targetColor);
            deductMove();
            return;
        }

        // Standard Swap Attempt Execution
        this.className = typeDragged;
        board[candyIdDragged].className = typeReplaced;
        
        setTimeout(() => {
            let hasMatches = scanAndExecuteMatches(false);
            if (hasMatches) {
                deductMove();
            } else {
                // Return to original positions if move yields zero points
                board[candyIdDragged].className = typeDragged;
                board[candyIdReplaced].className = typeReplaced;
                isProcessingLoops = false;
            }
        }, 150);
    }
}

function deductMove() {
    movesLeft--;
    document.getElementById('moves').innerText = movesLeft;
    checkGameThresholds();
}

function scanAndExecuteMatches(isSilentMode = false) {
    let matchFound = false;
    let itemsToDestroy = new Set();
    let pendingBonuses = [];

    // Horizontal Row Analyzer
    for (let r = 0; r < WIDTH; r++) {
        for (let c = 0; c < WIDTH - 2; c++) {
            let index = r * WIDTH + c;
            let currentType = board[index].className.split(' ')[1];

            if (currentType && currentType !== 'color-bomb' && !board[index].classList.contains('matched')) {
                let matchLength = 1;
                while (c + matchLength < WIDTH && board[index + matchLength].className.includes(currentType)) {
                    matchLength++;
                }
                if (matchLength >= 3) {
                    matchFound = true;
                    let midIndex = index + Math.floor(matchLength / 2);
                    for (let m = 0; m < matchLength; m++) itemsToDestroy.add(index + m);
                    
                    if (!isSilentMode) {
                        if (matchLength >= 5) pendingBonuses.push({ id: midIndex, type: 'color-bomb' });
                        else if (matchLength === 4) pendingBonuses.push({ id: midIndex, type: 'bonus-row', targetClass: currentType });
                    }
                    c += matchLength - 1;
                }
            }
        }
    }

    // Vertical Column Analyzer
    for (let c = 0; c < WIDTH; c++) {
        for (let r = 0; r < WIDTH - 2; r++) {
            let index = r * WIDTH + c;
            let currentType = board[index].className.split(' ')[1];

            if (currentType && currentType !== 'color-bomb' && !board[index].classList.contains('matched')) {
                let matchLength = 1;
                while (r + matchLength < WIDTH && board[index + (matchLength * WIDTH)].className.includes(currentType)) {
                    matchLength++;
                }
                if (matchLength >= 3) {
                    matchFound = true;
                    let midIndex = index + (Math.floor(matchLength / 2) * WIDTH);
                    for (let m = 0; m < matchLength; m++) itemsToDestroy.add(index + (m * WIDTH));
                    
                    if (!isSilentMode) {
                        if (matchLength >= 5) pendingBonuses.push({ id: midIndex, type: 'color-bomb' });
                        else if (matchLength === 4) pendingBonuses.push({ id: midIndex, type: 'bonus-row', targetClass: currentType });
                    }
                    r += matchLength - 1;
                }
            }
        }
    }

    if (matchFound) {
        if (!isSilentMode) cascadeCount++;

        // Process Row Blaster chains safely
        itemsToDestroy.forEach(id => {
            if (board[id].classList.contains('bonus-row')) {
                let rowStartIndex = Math.floor(id / WIDTH) * WIDTH;
                createFloatingText(id, "ROW BLAST!");
                for (let i = 0; i < WIDTH; i++) itemsToDestroy.add(rowStartIndex + i);
            }
        });

        // Points Allocation Structure
        let incrementalPoints = itemsToDestroy.size * 15 * cascadeCount;
        if (!isSilentMode) {
            score += incrementalPoints;
            document.getElementById('score').innerText = score;
            
            // Draw floating scores on grid coordinate positions
            let firstElement = Array.from(itemsToDestroy)[0];
            createFloatingText(firstElement, `+${incrementalPoints}`);
            triggerArcadeAudio(180 + (cascadeCount * 60), 0.15, 'sine');

            if (cascadeCount >= 3) {
                spawnBigAlertOverlay("EXCELLENT COMBO!");
                triggerArcadeAudio(520, 0.3, 'triangle');
            }
        }

        // Apply visual destruction flag styles
        itemsToDestroy.forEach(id => board[id].classList.add('matched'));

        setTimeout(() => {
            itemsToDestroy.forEach(id => board[id].className = 'candy');
            
            // Instantly spawn generated bonuses safely above voids
            pendingBonuses.forEach(bonus => {
                if (bonus.type === 'color-bomb') {
                    board[bonus.id].className = 'candy color-bomb';
                } else if (bonus.type === 'bonus-row') {
                    board[bonus.id].className = `candy ${bonus.targetClass} bonus-row`;
                }
            });

            applyGravityDownpour();
        }, 220);
    } else {
        // Safe lock release once board completely layout balances
        isProcessingLoops = false;
        cascadeCount = 0;
    }

    return matchFound;
}

function executeColorBomb(bombId, targetColorClass) {
    let targetedSet = new Set();
    targetedSet.add(bombId);

    for (let i = 0; i < WIDTH * WIDTH; i++) {
        if (board[i].classList.contains(targetColorClass)) targetedSet.add(i);
    }

    spawnBigAlertOverlay("COLOR BOMB!");
    triggerArcadeAudio(150, 0.4, 'sawtooth');
    createFloatingText(bombId, "VAPORIZE!");

    targetedSet.forEach(id => board[id].classList.add('matched'));
    score += targetedSet.size * 25;
    document.getElementById('score').innerText = score;

    setTimeout(() => {
        targetedSet.forEach(id => board[id].className = 'candy');
        applyGravityDownpour();
    }, 220);
}

function applyGravityDownpour() {
    for (let c = 0; c < WIDTH; c++) {
        for (let r = WIDTH - 1; r >= 0; r--) {
            let index = r * WIDTH + c;
            if (board[index].className === 'candy') {
                let upperK = r - 1;
                while (upperK >= 0) {
                    let upperIndex = upperK * WIDTH + c;
                    if (board[upperIndex].className !== 'candy') {
                        board[index].className = board[upperIndex].className;
                        board[upperIndex].className = 'candy';
                        break;
                    }
                    upperK--;
                }
                if (board[index].className === 'candy') {
                    let randType = CANDY_TYPES[Math.floor(Math.random() * CANDY_TYPES.length)];
                    board[index].className = `candy ${randType}`;
                }
            }
        }
    }
    // Loop scan for cascades
    setTimeout(() => scanAndExecuteMatches(false), 200);
}

/* --- FLOATING NOTIFICATIONS SYSTEM --- */
function createFloatingText(index, userString) {
    const targetElement = board[index];
    if (!targetElement) return;
    
    const floatDiv = document.createElement('div');
    floatDiv.className = 'floating-text';
    floatDiv.innerText = userString;
    
    // Pin location calculation relative to active tile offset layouts
    floatDiv.style.left = `${targetElement.offsetLeft + 10}px`;
    floatDiv.style.top = `${targetElement.offsetTop + 10}px`;
    
    document.getElementById('game-container').appendChild(floatDiv);
    setTimeout(() => floatDiv.remove(), 700);
}

function spawnBigAlertOverlay(alertString) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'floating-text combo-alert';
    alertDiv.innerText = alertString;
    alertDiv.style.left = '50%';
    alertDiv.style.top = '50%';
    alertDiv.style.position = 'absolute';
    
    document.getElementById('game-container').appendChild(alertDiv);
    setTimeout(() => alertDiv.remove(), 800);
}

/* --- Retro Synth Sound Engine --- */
function triggerArcadeAudio(freq, lifecycleDuration, waveformType = 'sine') {
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        osc.type = waveformType;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        if (waveformType === 'sawtooth') {
            osc.frequency.linearRampToValueAtTime(40, audioCtx.currentTime + lifecycleDuration);
        }

        gainNode.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + lifecycleDuration);

        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        osc.start();
        osc.stop(audioCtx.currentTime + lifecycleDuration);
    } catch (e) {
        // Catches browser audio sandbox constraints gracefully
    }
}

function checkGameThresholds() {
    setTimeout(() => {
        if (score >= 1500) {
            isGameOver = true;
            alert("✨ VICTORIOUS FLAVOR! You achieved the target score! ✨");
            document.getElementById('menu-screen').classList.remove('hidden');
        } else if (movesLeft <= 0) {
            isGameOver = true;
            alert("💥 OUT OF MOVES! Give it another shot!");
            document.getElementById('menu-screen').classList.remove('hidden');
        }
    }, 600);
}

