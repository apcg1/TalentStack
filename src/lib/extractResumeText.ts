'use client';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function extractResumeText(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File exceeds the 5 MB limit. Please upload a smaller PDF or DOCX.');
  }

  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.txt') || file.type === 'text/plain') {
    const text = (await file.text()).trim();
    if (!text) throw new Error('That text file appears to be empty.');
    return text;
  }

  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    const { getDocumentProxy, extractText } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buffer));

    try {
      const result = await extractText(pdf, { mergePages: true });
      const rawText = result.text as unknown;
      const combined = (
        Array.isArray(rawText)
          ? rawText.join('\n\n')
          : typeof rawText === 'string'
            ? rawText
            : ''
      ).trim();

      if (combined.length < 30) {
        throw new Error(
          'Could not read selectable text from this PDF (it may be a scanned image). Try pasting your text instead.'
        );
      }

      return combined;
    } finally {
      const doc = pdf as unknown as { destroy?: () => Promise<void> | void };
      if (typeof doc.destroy === 'function') {
        await doc.destroy();
      }
    }
  }

  if (
    lowerName.endsWith('.docx') ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const buffer = await file.arrayBuffer();
    const { unzipSync, strFromU8 } = await import('fflate');

    const entries = unzipSync(new Uint8Array(buffer), {
      filter: (entry) => entry.name === 'word/document.xml',
    });

    const xmlBytes = entries['word/document.xml'];
    if (!xmlBytes) {
      throw new Error('Could not locate document text inside this .docx file.');
    }

    const xmlString = strFromU8(xmlBytes);
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'application/xml');
    const paragraphs = Array.from(xmlDoc.getElementsByTagNameNS('*', 'p'));

    const lines = paragraphs
      .map((p) => {
        const textNodes = Array.from(p.getElementsByTagNameNS('*', 't'));
        return textNodes.map((node) => node.textContent || '').join('');
      })
      .map((line) => line.trim())
      .filter(Boolean);

    const combined = lines.join('\n').trim();
    if (combined.length < 20) {
      throw new Error('Could not extract readable text from this .docx file.');
    }

    return combined;
  }

  throw new Error('Unsupported file format. Please upload a .pdf, .docx, or .txt file.');
}
