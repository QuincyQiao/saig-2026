// Download the raw NDEF message (no Type 2 TLV wrapper or private fields).
export function downloadNdef(ndef) {
  const bytes = Uint8Array.from(ndef.ndefHex.split(' '), octet => parseInt(octet, 16));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  link.download = `markyin-${ndef.webNfcJson.capsuleId}.ndef`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
