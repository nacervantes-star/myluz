-- Esquema MyLuz (idempotente: se ejecuta en cada arranque)
CREATE TABLE IF NOT EXISTS rol (
  id      SERIAL PRIMARY KEY,
  nombre  VARCHAR(20) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS usuario (
  cod_usuario      SERIAL PRIMARY KEY,
  username         VARCHAR(50) UNIQUE NOT NULL,
  password_hash    TEXT NOT NULL,
  nombre_completo  VARCHAR(120) NOT NULL,
  id_rol           INT NOT NULL REFERENCES rol(id),
  activo           BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS producto (
  cod_producto       SERIAL PRIMARY KEY,
  nombre             VARCHAR(150) NOT NULL,
  categoria          VARCHAR(60) NOT NULL,
  precio_unitario    NUMERIC(10,2) NOT NULL CHECK (precio_unitario >= 0),
  stock              INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  stock_minimo       INT NOT NULL DEFAULT 10 CHECK (stock_minimo >= 0),
  fecha_vencimiento  DATE,
  requiere_receta    BOOLEAN NOT NULL DEFAULT FALSE,
  activo             BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS cliente (
  cod_cliente    SERIAL PRIMARY KEY,
  nom_cliente    VARCHAR(120) NOT NULL,
  doc_identidad  VARCHAR(11) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS venta (
  nro_venta    SERIAL PRIMARY KEY,
  client_uuid  UUID UNIQUE,                       -- idempotencia para la cola offline
  fecha_venta  TIMESTAMPTZ NOT NULL DEFAULT now(),
  cod_cliente  INT NOT NULL REFERENCES cliente(cod_cliente),
  cod_usuario  INT NOT NULL REFERENCES usuario(cod_usuario),
  descuento    NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0),
  total        NUMERIC(10,2) NOT NULL CHECK (total >= 0)
);
CREATE INDEX IF NOT EXISTS idx_venta_fecha ON venta(fecha_venta);

CREATE TABLE IF NOT EXISTS detalle_venta (
  id               SERIAL PRIMARY KEY,
  nro_venta        INT NOT NULL REFERENCES venta(nro_venta) ON DELETE CASCADE,
  cod_producto     INT NOT NULL REFERENCES producto(cod_producto),
  cantidad         INT NOT NULL CHECK (cantidad > 0),
  precio_unitario  NUMERIC(10,2) NOT NULL,
  subtotal         NUMERIC(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS proveedor (
  id_proveedor      SERIAL PRIMARY KEY,
  nombre_proveedor  VARCHAR(150) NOT NULL,
  ruc_proveedor     VARCHAR(11) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS compra (
  id_compra     SERIAL PRIMARY KEY,
  id_proveedor  INT NOT NULL REFERENCES proveedor(id_proveedor),
  cod_usuario   INT NOT NULL REFERENCES usuario(cod_usuario),
  fecha_compra  DATE NOT NULL,
  total         NUMERIC(12,2) NOT NULL CHECK (total >= 0)
);

CREATE TABLE IF NOT EXISTS detalle_compra (
  id             SERIAL PRIMARY KEY,
  id_compra      INT NOT NULL REFERENCES compra(id_compra) ON DELETE CASCADE,
  cod_producto   INT NOT NULL REFERENCES producto(cod_producto),
  cantidad       INT NOT NULL CHECK (cantidad > 0),
  precio_compra  NUMERIC(10,2) NOT NULL CHECK (precio_compra >= 0),
  subtotal       NUMERIC(12,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS chatbot_log (
  id             SERIAL PRIMARY KEY,
  fecha          TIMESTAMPTZ NOT NULL DEFAULT now(),
  tipo_consulta  VARCHAR(40) NOT NULL,
  actor          VARCHAR(20) NOT NULL DEFAULT 'CLIENTE',
  consulta       TEXT NOT NULL,
  respuesta      TEXT NOT NULL
);
