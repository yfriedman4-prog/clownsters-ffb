export const modes = { rawPPG: 'Raw PPG', adjustedPPG: 'aPPG', ppgPlus: 'PPG+' }
export const record = row => row.games ? [row.wins, row.losses, ...(row.ties ? [row.ties] : [])].join('–') : '—'
