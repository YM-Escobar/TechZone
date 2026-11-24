"""Normalización del texto: minúsculas, sin tildes, sin signos ni palabras vacías, con sinónimos."""
import re
import unicodedata

STOPWORDS = frozenset("""
a al algo algun alguna algunas alguno algunos ante antes aqui asi aun bien cada como con contra cual cuales
de del desde donde dos e el ella ellas ello ellos en entonces entre era eres es esa esas ese eso esos esta
estas este esto estos estoy fue ha hace hacer hay he la las le les lo los mas me mi mis mucho muy ni no nos
o os otra otro para pero poco por porque puede pueden puedo que quien se sea ser si sin sobre solo son su sus
tambien tan te tengo ti tiene todo tu tus un una uno unos usted ustedes va vez y ya yo hola buenas buenos dias
tardes noches porfa favor gracias quiero quisiera necesito saber ayuda ayudame dime decir oye
cuanto cuanta cuantos cuantas cual cuales debe deberia tener tienes hago hacer
""".split())

# Frases y palabras equivalentes → forma canónica. Las frases de varias palabras van primero.
SYNONYMS: list[tuple[str, str]] = [
    ("tarjeta de video", "gpu"), ("tarjeta grafica", "gpu"), ("tarjeta de graficos", "gpu"), ("grafica", "gpu"),
    ("graficas", "gpu"), ("vga", "gpu"), ("placa de video", "gpu"), ("targeta de video", "gpu"),
    ("fuente de poder", "psu"), ("fuente de alimentacion", "psu"), ("fuente", "psu"), ("fuentes", "psu"),
    ("placa madre", "motherboard"), ("placa base", "motherboard"), ("tarjeta madre", "motherboard"),
    ("board", "motherboard"), ("mobo", "motherboard"), ("placa", "motherboard"), ("mother", "motherboard"),
    ("memoria ram", "ram"), ("memorias", "ram"), ("memoria", "ram"),
    ("procesador", "cpu"), ("procesadores", "cpu"), ("micro", "cpu"),
    ("disco duro", "almacenamiento"), ("disco solido", "ssd"), ("unidad de estado solido", "ssd"),
    ("disco", "almacenamiento"), ("discos", "almacenamiento"),
    ("refrigeracion liquida", "refrigeracion"), ("disipador", "refrigeracion"), ("cooler", "refrigeracion"),
    ("enfriamiento", "refrigeracion"), ("ventilador", "refrigeracion"),
    ("computador", "pc"), ("computadora", "pc"), ("ordenador", "pc"), ("equipo", "pc"), ("torre", "gabinete"),
    ("case", "gabinete"), ("caja", "gabinete"),
    ("contrasena", "password"), ("clave", "password"),
    ("correo", "email"), ("mail", "email"), ("e-mail", "email"),
    ("cuello de botella", "bottleneck"),
    ("configurador", "builder"), ("armador", "builder"), ("armar", "builder"), ("ensamblar", "builder"),
    ("ensamble", "build"), ("configuracion", "build"), ("configuraciones", "build"), ("builds", "build"),
    ("asesoria", "asesoria"), ("asesorias", "asesoria"), ("asesor", "asesoria"),
    ("costo", "precio"), ("cuesta", "precio"), ("vale", "precio"), ("valor", "precio"), ("precios", "precio"),
    ("dolares", "usd"), ("dolar", "usd"), ("comprar", "compra"), ("compro", "compra"), ("tienda", "compra"),
    ("tiendas", "compra"), ("borrar", "eliminar"), ("borro", "eliminar"), ("borra", "eliminar"),
    ("quitar", "eliminar"), ("inteligencia artificial", "ia"),
]

_PHRASES = sorted(SYNONYMS, key=lambda pair: -len(pair[0]))


def strip_accents(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")


def clean(text: str) -> str:
    """Minúsculas, sin tildes y sin signos (conserva letras, números y espacios)."""
    text = strip_accents(text.lower())
    text = re.sub(r"[^a-z0-9\s-]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def apply_synonyms(text: str) -> str:
    padded = f" {text} "
    for phrase, canonical in _PHRASES:
        padded = padded.replace(f" {phrase} ", f" {canonical} ")
    return padded.strip()


def tokens(text: str) -> list[str]:
    """Tokens normalizados con sinónimos y sin palabras vacías."""
    words = apply_synonyms(clean(text)).split()
    return [w for w in words if w not in STOPWORDS and len(w) > 1]


def stem(token: str) -> str:
    """Raíz aproximada: los 5 primeros caracteres (olvidé/olvido → «olvid», venden/vende → «vende»)."""
    return token[:5] if len(token) > 5 else token


def normalize(text: str) -> str:
    return " ".join(tokens(text))
