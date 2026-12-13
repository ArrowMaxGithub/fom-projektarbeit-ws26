const PLAYER_COLORS = [
    '#e6194B', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#f032e6', '#bfef45', '#469990', '#dcbeff', '#9A6324', '#800000', '#aaffc3', '#808000',
];

export function getPlayerColor(name: string): string {
    let hash = 0;

    for (let i = 0; i < name.length; i++) {
        hash = (hash * 31 + name.charCodeAt(i)) % PLAYER_COLORS.length;
    }

    return PLAYER_COLORS[hash];
}
