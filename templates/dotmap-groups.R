# Dot Map, colored by group
# Question: Which kinds of places host the book-sharing boxes in this sample?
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

# Color and shape both show the group, so no one has to rely on color alone
colors <- c("School" = "#3F8FD2", "Park" = "#C98500", "Shop" = "#D55181")
shapes <- c("School" = 21, "Park" = 24, "Shop" = 22)

p <- ggplot() +
  geom_sf(data = st_union(ohio), fill = "#1E2530", color = "#3A4656", linewidth = 0.5) +
  geom_point(data = df, aes(x = lon, y = lat, fill = host, shape = host),
             size = 2.8, color = "#161B23", stroke = 0.5) +
  scale_fill_manual(values = colors, breaks = names(colors)) +
  scale_shape_manual(values = shapes, breaks = names(shapes)) +
  guides(fill = guide_legend(override.aes = list(size = 4))) +
  labs(x = NULL, y = NULL,
       caption = "Each mark is one book-sharing box. Sample values.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("dotmap-groups.png", p, width = 9, height = 6, dpi = 200)
p
