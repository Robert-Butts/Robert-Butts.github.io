# Dot Map
# Question: Where can people in this sample find a free book-sharing box?
# Put this script and dotmap.csv in the same folder, then in RStudio choose
# Session > Set Working Directory > To Source File Location.
# Also needs: sf, maps. Run install.packages(c("sf", "maps")) once.

library(tidyverse)
library(sf)

# ---- Gallery look: dark background, soft gray text ----
font <- "IBM Plex Sans"   # use "sans" if IBM Plex Sans is not installed
ink  <- "#8B97A7"

theme_gallery <- function() {
  theme_minimal(base_size = 16, base_family = font) +
    theme(
      plot.background  = element_rect(fill = "#161B23", color = NA),
      panel.grid       = element_line(color = "#222A34"),
      panel.grid.minor = element_blank(),
      text             = element_text(color = ink),
      axis.text        = element_text(color = ink),
      legend.position  = "top",
      legend.title     = element_blank(),
      plot.margin      = margin(24, 28, 18, 18)
    )
}

# Ohio's county outlines come with the maps package, so there is nothing to download
ohio <- st_as_sf(maps::map("county", "ohio", plot = FALSE, fill = TRUE)) |>
  mutate(county = str_to_title(str_remove(ID, "ohio,")))

df <- read_csv("dotmap.csv", show_col_types = FALSE)

p <- ggplot() +
  geom_sf(data = st_union(ohio), fill = "#1E2530", color = "#3A4656", linewidth = 0.5) +
  # shape 21 has a fill and an outline; the dark outline keeps crowded dots apart
  geom_point(data = df, aes(x = lon, y = lat),
             shape = 21, size = 2.8, fill = "#C1E069", color = "#161B23", stroke = 0.5) +
  labs(x = NULL, y = NULL,
       caption = "Each dot is one book-sharing box, at its own location. Sample values.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("dotmap.png", p, width = 9, height = 6, dpi = 200)
p
