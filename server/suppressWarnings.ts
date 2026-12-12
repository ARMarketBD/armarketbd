// Suppress Node.js Experimental Warnings (SQLite & Experimental Features)
if (typeof process !== 'undefined') {
  const originalEmit = process.emitWarning;
  process.emitWarning = (warning: string | Error, ...args: any[]) => {
    const name = typeof warning === 'object' ? warning?.name : (args[0] || '');
    const msg = typeof warning === 'string' ? warning : warning?.message || '';
    
    if (
      msg.toLowerCase().includes('sqlite') ||
      msg.toLowerCase().includes('experimental') ||
      name === 'ExperimentalWarning'
    ) {
      return;
    }
    return (originalEmit as any).call(process, warning, ...args);
  };

  process.removeAllListeners('warning');
  process.on('warning', (warning) => {
    if (
      warning.name === 'ExperimentalWarning' ||
      warning.message.toLowerCase().includes('sqlite')
    ) {
      return;
    }
  });
}
