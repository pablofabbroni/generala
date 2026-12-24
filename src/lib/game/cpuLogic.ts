import { Category, DiceState, Variants } from "@/types/game";
import { calculatePotentialScores } from "./scoreCalculator";
import { getCategories } from "../categories";
import { upperSum } from "../scoring";

const UPPER_CATS: Category[] = ["ones", "twos", "threes", "fours", "fives", "sixes"];
const UPPER_FACE_MAP: Record<number, Category> = {
    1: "ones",
    2: "twos",
    3: "threes",
    4: "fours",
    5: "fives",
    6: "sixes",
};

// Orden óptimo para tachar con 0 (sacrificar primero las más difíciles/menos rentables)
const SACRIFICE_ORDER: Category[] = [
    "doubleGenerala",
    "generala",
    "ones",
    "minorStraight",
    "twos",
    "majorStraight",
    "poker",
    "full",
    "threes",
    "fours",
    "fives",
    "sixes",
    "chance",
];

export function getCPUMove(
    dice: DiceState[],
    rollsLeft: number,
    scorecard: Partial<Record<Category, number>>,
    difficulty: "easy" | "medium" | "hard" = "medium",
    variants: Variants
): { action: "roll" | "select"; category?: Category; lockIndices?: number[] } {
    const potentialScores = calculatePotentialScores(dice, scorecard, rollsLeft);
    const availableCategories = getCategories(variants).filter(
        (cat) => scorecard[cat] === undefined
    );

    if (availableCategories.length === 0) {
        return { action: "select", category: undefined };
    }

    // Primer tiro obligatorio
    if (rollsLeft === 3) {
        return { action: "roll", lockIndices: [] };
    }

    // Sin tiros restantes -> elegir la mejor categoría según dificultad
    if (rollsLeft <= 0) {
        return {
            action: "select",
            category: chooseBestCategory(potentialScores, availableCategories, scorecard, variants, difficulty),
        };
    }

    // Si ya tenemos una mano mayor DISPONIBLE en planilla, evaluamos plantarnos
    const openMajorHit = (["doubleGenerala", "generala", "poker", "full", "majorStraight"] as Category[])
        .find((c) => availableCategories.includes(c) && (potentialScores[c] ?? 0) > 0);

    if (openMajorHit) {
        return { action: "select", category: openMajorHit };
    }

    // Nivel EASY: decisiones simples/casuales
    if (difficulty === "easy") {
        // A veces se conforma rápido con cualquier puntaje >= 12
        const bestImmediate = findHighestScoreCategory(potentialScores, availableCategories);
        if ((potentialScores[bestImmediate] ?? 0) >= 12 && Math.random() < 0.45) {
            return { action: "select", category: bestImmediate };
        }
        const lockIndices = getEasyLockIndices(dice);
        return { action: "roll", lockIndices };
    }

    // Nivel HARD: si sacó 4 o 5 dados iguales de 4/5/6 y esa categoría superior está abierta, puede plantarse o buscar Generala
    if (difficulty === "hard") {
        const currentUpper = upperSum(scorecard);
        for (const face of [6, 5, 4]) {
            const cat = UPPER_FACE_MAP[face];
            if (availableCategories.includes(cat) && (potentialScores[cat] ?? 0) >= face * 4) {
                // Si todavía está abierta Generala/Poker y queda 1 tiro, busca 5 iguales bloqueando los 4
                const canGoHigher = availableCategories.includes("generala") || availableCategories.includes("poker");
                if (!canGoHigher || (variants.upperBonus63 && currentUpper < 63 && currentUpper + (potentialScores[cat] ?? 0) >= 63)) {
                    return { action: "select", category: cat };
                }
            }
        }
        const lockIndices = getHardLockIndices(dice, availableCategories, scorecard, variants);
        return { action: "roll", lockIndices };
    }

    // Nivel MEDIUM (default): estrategia balanceada
    const lockIndices = getMediumLockIndices(dice, availableCategories);
    return { action: "roll", lockIndices };
}

function getEasyLockIndices(dice: DiceState[]): number[] {
    const counts: Record<number, number> = {};
    for (const d of dice) counts[d.value] = (counts[d.value] || 0) + 1;

    let bestVal = -1;
    let bestCount = 0;
    for (const [v, c] of Object.entries(counts)) {
        if (c > bestCount) {
            bestCount = c;
            bestVal = Number(v);
        }
    }

    if (bestCount >= 2) {
        return dice.map((d, i) => (d.value === bestVal ? i : -1)).filter((i) => i !== -1);
    }
    // En easy a veces guarda un dado alto al azar
    const maxVal = Math.max(...dice.map((d) => d.value));
    const idx = dice.findIndex((d) => d.value === maxVal);
    return idx >= 0 && Math.random() < 0.5 ? [idx] : [];
}

function getMediumLockIndices(dice: DiceState[], available: Category[]): number[] {
    const counts: Record<number, number> = {};
    for (const d of dice) counts[d.value] = (counts[d.value] || 0) + 1;

    let bestVal = -1;
    let bestCount = 0;
    for (const [v, c] of Object.entries(counts)) {
        const num = Number(v);
        if (c > bestCount || (c === bestCount && num > bestVal)) {
            bestCount = c;
            bestVal = num;
        }
    }

    // Guardar pares, tríos o pókers
    if (bestCount >= 2) {
        return dice.map((d, i) => (d.value === bestVal ? i : -1)).filter((i) => i !== -1);
    }

    // Buscar proyecto de escalera solo si alguna escalera está disponible
    if (available.includes("majorStraight") || available.includes("minorStraight")) {
        const straightIndices = findBestStraightHold(dice);
        if (straightIndices.length >= 3) return straightIndices;
    }

    return [];
}

function getHardLockIndices(
    dice: DiceState[],
    available: Category[],
    scorecard: Partial<Record<Category, number>>,
    variants: Variants
): number[] {
    const counts: Record<number, number> = {};
    for (const d of dice) counts[d.value] = (counts[d.value] || 0) + 1;

    const pairsOrMore = Object.entries(counts)
        .map(([v, c]) => ({ value: Number(v), count: c }))
        .filter((x) => x.count >= 2)
        .sort((a, b) => b.count - a.count || b.value - a.value);

    // Si hay dos pares y Full está abierto, guardar ambos pares (4 dados) para buscar Full!
    if (pairsOrMore.length === 2 && pairsOrMore[0].count === 2 && pairsOrMore[1].count === 2 && available.includes("full")) {
        const targetVals = new Set([pairsOrMore[0].value, pairsOrMore[1].value]);
        return dice.map((d, i) => (targetVals.has(d.value) ? i : -1)).filter((i) => i !== -1);
    }

    // Si hay 4 dados de escalera y majorStraight está disponible, priorizar escalera sobre un par bajo
    if (available.includes("majorStraight")) {
        const straightIndices = findBestStraightHold(dice);
        if (straightIndices.length >= 4 && (!pairsOrMore[0] || pairsOrMore[0].count < 3)) {
            return straightIndices;
        }
    }

    // Evaluar el mejor grupo repetido priorizando caras cuya categoría superior esté abierta o buscando Bonus 63
    if (pairsOrMore.length > 0) {
        const needBonus = variants.upperBonus63 && upperSum(scorecard) < 63;
        const best = [...pairsOrMore].sort((a, b) => {
            const scoreA = a.count * 10 + (available.includes(UPPER_FACE_MAP[a.value]) ? a.value * (needBonus ? 1.5 : 1) : 0);
            const scoreB = b.count * 10 + (available.includes(UPPER_FACE_MAP[b.value]) ? b.value * (needBonus ? 1.5 : 1) : 0);
            return scoreB - scoreA;
        })[0];

        return dice.map((d, i) => (d.value === best.value ? i : -1)).filter((i) => i !== -1);
    }

    if (available.includes("majorStraight") || available.includes("minorStraight")) {
        const straightIndices = findBestStraightHold(dice);
        if (straightIndices.length >= 3) return straightIndices;
    }

    // Con 5 dados distintos y sin escalera, retener el dado más alto si su casilla superior sigue libre
    const sortedFaces = [6, 5, 4].find((f) => available.includes(UPPER_FACE_MAP[f]) && counts[f]);
    if (sortedFaces) {
        const idx = dice.findIndex((d) => d.value === sortedFaces);
        if (idx >= 0) return [idx];
    }

    return [];
}

function findBestStraightHold(dice: DiceState[]): number[] {
    const sets = [
        [1, 2, 3, 4, 5],
        [2, 3, 4, 5, 6],
        [1, 3, 4, 5, 6],
    ];
    let best: number[] = [];
    for (const set of sets) {
        const seen = new Set<number>();
        const indices: number[] = [];
        for (let i = 0; i < dice.length; i++) {
            const v = dice[i].value;
            if (set.includes(v) && !seen.has(v)) {
                seen.add(v);
                indices.push(i);
            }
        }
        if (indices.length > best.length) best = indices;
    }
    return best;
}

function findHighestScoreCategory(
    potential: Partial<Record<Category, number>>,
    available: Category[]
): Category {
    let bestCat = available[0];
    let maxScore = -1;
    for (const cat of available) {
        const score = potential[cat] ?? 0;
        if (score > maxScore) {
            maxScore = score;
            bestCat = cat;
        }
    }
    return bestCat;
}

function chooseBestCategory(
    potential: Partial<Record<Category, number>>,
    available: Category[],
    scorecard: Partial<Record<Category, number>>,
    variants: Variants,
    difficulty: "easy" | "medium" | "hard"
): Category {
    if (difficulty === "easy") {
        return findHighestScoreCategory(potential, available);
    }

    // Si todas las disponibles dan 0, sacrificar con inteligencia
    const nonZero = available.filter((c) => (potential[c] ?? 0) > 0);
    if (nonZero.length === 0) {
        for (const sac of SACRIFICE_ORDER) {
            if (available.includes(sac)) return sac;
        }
        return available[0];
    }

    if (difficulty === "medium") {
        // Evitar gastar Chance si hay otra opción razonable (>= 10 pts)
        const withoutChance = nonZero.filter((c) => c !== "chance");
        const bestNoChance = withoutChance.length > 0 ? findHighestScoreCategory(potential, withoutChance) : null;
        if (bestNoChance && (potential[bestNoChance] ?? 0) >= 10) {
            return bestNoChance;
        }
        return findHighestScoreCategory(potential, nonZero);
    }

    // HARD: evaluar valor ponderado (proteger Chance y buscar Bonus 63)
    const currentUpper = upperSum(scorecard);
    let bestCat = nonZero[0];
    let bestWeight = -Infinity;

    for (const cat of nonZero) {
        const raw = potential[cat] ?? 0;
        let weight = raw;

        // Penalizar usar Chance con puntajes bajos
        if (cat === "chance" && raw < 22) {
            weight -= 10;
        }

        // Premiar completar o acercarse al Bonus 63 en sección superior
        if (UPPER_CATS.includes(cat)) {
            const faceVal = UPPER_CATS.indexOf(cat) + 1;
            const par = faceVal * 3;
            if (variants.upperBonus63 && currentUpper < 63) {
                if (currentUpper + raw >= 63) weight += 28;
                else if (raw >= par) weight += 8;
            }
        }

        // Premiar juegos mayores
        if (cat === "generala" || cat === "doubleGenerala" || cat === "poker" || cat === "full") {
            weight += 6;
        }

        if (weight > bestWeight) {
            bestWeight = weight;
            bestCat = cat;
        }
    }

    return bestCat;
}
