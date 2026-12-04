"""Guía de lectura de las tablas anuales. Las definiciones resumen los documentos oficiales archivados."""

from comun import ultimo_original


DEFINICIONES = {
    "hechos": "Interior cuenta las infracciones que llegan a conocimiento policial mediante una denuncia o una actuación de los propios agentes.",
    "ciber": "Interior registra los hechos conocidos por la policía que clasifica dentro de los grupos de cibercriminalidad del Portal.",
    "esclarecidos": "Interior considera esclarecido un hecho por detención en flagrancia, identificación del autor, confesión verificada o pruebas sólidas. También incluye investigaciones que descartan que hubiera infracción.",
    "menores_interior": "Interior considera menores, a efectos penales, a las personas de 14 a 17 años (Código Penal, art. 19, y LO 5/2000, art. 3), y extranjeras a las que no tienen la nacionalidad española. Distingue la detención, con privación de libertad y puesta a disposición judicial, de la investigación, sin esa privación.",
    "detenciones": "Interior distingue la detención, que implica privación de libertad y puesta a disposición judicial, de la investigación, que atribuye participación en un hecho sin esa privación de libertad.",
    "adultos": "El INE estudia a las personas adultas con sentencia firme inscrita durante el año de referencia y los delitos que figuran en esas condenas. Asigna el territorio según el órgano judicial que dicta sentencia.",
    "menores": "El INE estudia a las personas de 14 a 17 años con sentencia firme inscrita en los registros correspondientes durante el año de referencia. El territorio corresponde al órgano judicial que dicta sentencia.",
}

# Documento oficial aplicable, qué mide la tabla y límite de interpretación.
FICHAS = {
    "hechos": ("hechos", "Infracciones penales registradas por las policías que aportan datos, por territorio y tipología.",
               "Quedan fuera los hechos que nunca llegan a conocimiento policial. Una infracción registrada no identifica necesariamente a un autor."),
    "ciber": ("ciber", "Hechos conocidos clasificados por Interior como cibercriminalidad, según el grupo penal elegido.",
              "No recoge todos los incidentes informáticos. Sus categorías se solapan con las de infracciones registradas."),
    "esclarecidos": ("esclarecidos", "Hechos que la policía clasifica como esclarecidos, según la tipología y el territorio de registro.",
                     "El esclarecimiento policial no acredita una condena. El recuento por sí solo tampoco indica un porcentaje de resolución."),
    "detenciones": ("detenciones", "Actuaciones de detención o investigación que registra la policía para la tipología elegida.",
                    "Una misma persona puede figurar varias veces. La investigación y la detención no acreditan culpabilidad."),
    "det_extranjeros": ("detenciones", "Actuaciones policiales relativas a personas de nacionalidad extranjera, por tipología.",
                        "No cuenta residentes extranjeros únicos. Puede incluir personas de paso y varias actuaciones sobre una persona."),
    "det_no_extranjeros": ("detenciones", "Diferencia entre el total de actuaciones y las relativas a extranjeros del mismo territorio, tipología y año.",
                           "La diferencia no acredita la nacionalidad española de cada caso. Es un cálculo propio a partir de dos tablas oficiales."),
    "det_pais": ("detenciones", "Actuaciones relativas a extranjeros por nacionalidad o agrupación publicada. El total coincide con el de la tabla de extranjeros por tipología.",
                 "Esta tabla no desglosa las actuaciones por delito. Tampoco mide el riesgo individual por nacionalidad."),
    "det_menores": ("detenciones", "menores_interior", "Actuaciones de detención o investigación de personas de 14 a 17 años que registra la policía, por tipología.",
                    "Una misma persona puede figurar varias veces. No acredita culpabilidad ni es una condena; las condenas de menores son otro dato (INE)."),
    "det_menores_ext": ("detenciones", "menores_interior", "Actuaciones policiales relativas a personas de 14 a 17 años sin nacionalidad española, por tipología.",
                        "No cuenta personas distintas ni residentes. Las diferencias por nacionalidad no indican causas."),
    "det_menores_esp": ("detenciones", "menores_interior", "Actuaciones policiales relativas a personas de 14 a 17 años de nacionalidad española, por tipología.",
                        "No cuenta personas distintas. Interior publica esta cifra para menores; para todas las edades no la publica."),
    "condenados": ("adultos", "Personas adultas con condena firme inscrita en el año, según la nacionalidad seleccionada.",
                   "No cuenta delitos individuales ni sitúa a las personas por domicilio. Los hechos pueden corresponder a años anteriores."),
    "condenados_menores": ("menores", "Personas de 14 a 17 años con condena firme inscrita en el año, según la nacionalidad seleccionada.",
                           "No cuenta detenciones de menores ni el número de infracciones cometidas en ese mismo año."),
    "delitos_condenados": ("adultos", "Delitos que constan en condenas firmes de personas adultas inscritas durante el año.",
                          "Una persona puede figurar en varios delitos. Ni el año de inscripción ni el territorio judicial identifican cuándo o dónde ocurrió cada hecho."),
}


def ficha(indicador):
    """FICHAS: (documento, mide, límite) o (documento, clave de definición, mide, límite)."""
    documento, *resto = FICHAS[indicador]
    definicion, mide, limite = resto if len(resto) == 3 else (documento, *resto)
    original = ultimo_original("metodologia", documento + ".pdf")
    return {"mide": mide, "limite": limite, "definicion": DEFINICIONES[definicion], "url": original["url"]}
