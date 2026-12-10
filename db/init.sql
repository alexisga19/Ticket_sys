SET NAMES utf8mb4;
CREATE TABLE espacios (id INT AUTO_INCREMENT PRIMARY KEY, nombre VARCHAR(80) NOT NULL,
  filas TINYINT NOT NULL, columnas TINYINT NOT NULL);
CREATE TABLE eventos (id INT AUTO_INCREMENT PRIMARY KEY, titulo VARCHAR(120) NOT NULL, descripcion VARCHAR(300));
-- Una "función" es un evento en un espacio, fecha y hora
CREATE TABLE funciones (id INT AUTO_INCREMENT PRIMARY KEY, evento_id INT NOT NULL, espacio_id INT NOT NULL,
  fecha_hora DATETIME NOT NULL, precio DECIMAL(8,2) NOT NULL,
  UNIQUE (espacio_id, fecha_hora),
  FOREIGN KEY (evento_id) REFERENCES eventos(id), FOREIGN KEY (espacio_id) REFERENCES espacios(id));
CREATE TABLE ordenes (id INT AUTO_INCREMENT PRIMARY KEY, codigo CHAR(36) NOT NULL UNIQUE, funcion_id INT NOT NULL,
  cliente VARCHAR(80) NOT NULL, total DECIMAL(10,2) NOT NULL DEFAULT 0, creada DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (funcion_id) REFERENCES funciones(id));
-- Cada función tiene su propia copia de asientos (fila = letra, numero = columna)
CREATE TABLE asientos (id INT AUTO_INCREMENT PRIMARY KEY, funcion_id INT NOT NULL, fila CHAR(1) NOT NULL,
  numero TINYINT NOT NULL, estado ENUM('libre','ocupado') NOT NULL DEFAULT 'libre', orden_id INT,
  UNIQUE (funcion_id, fila, numero),
  FOREIGN KEY (funcion_id) REFERENCES funciones(id), FOREIGN KEY (orden_id) REFERENCES ordenes(id));
-- Al crear una función se generan sus asientos automáticamente
CREATE TRIGGER crear_asientos AFTER INSERT ON funciones FOR EACH ROW
  INSERT INTO asientos (funcion_id, fila, numero)
  WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 26)
  SELECT NEW.id, CHAR(64+f.i USING utf8mb4), c.i FROM espacios e
  JOIN n f ON f.i <= e.filas JOIN n c ON c.i <= e.columnas WHERE e.id = NEW.espacio_id;
-- Datos de prueba
INSERT INTO espacios (nombre, filas, columnas) VALUES ('Auditorio principal', 8, 12), ('Foro pequeño', 5, 8);
INSERT INTO eventos (titulo, descripcion) VALUES ('Concierto de Rock', 'Bandas locales en vivo'), ('Obra de teatro', 'Comedia en dos actos');
INSERT INTO funciones (evento_id, espacio_id, fecha_hora, precio) VALUES
  (1, 1, CURDATE() + INTERVAL 10 DAY + INTERVAL 19 HOUR, 250),
  (1, 1, CURDATE() + INTERVAL 11 DAY + INTERVAL 19 HOUR, 250),
  (2, 2, CURDATE() + INTERVAL 15 DAY + INTERVAL 18 HOUR, 180);
