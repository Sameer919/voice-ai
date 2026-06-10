import styles from './AudioVisualizer.module.css';

export default function AudioVisualizer({ level, isListening, isSpeaking }) {
  // Normalize level (0-100) to a more usable range for animation
  const scale = 1 + (level / 100) * 1.5;
  const opacity = 0.3 + (level / 100) * 0.7;

  return (
    <div className={styles.container}>
      {isListening && (
        <div 
          className={styles.wave} 
          style={{ 
            transform: `scale(${scale})`,
            opacity: opacity,
            backgroundColor: 'var(--primary-color, #007bff)'
          }} 
        />
      )}
      {isSpeaking && (
        <div className={`${styles.wave} ${styles.speaking}`} />
      )}
    </div>
  );
}
