# Gantt Chart
# Question: When does each step of a summer course redesign happen?
# Put this script and gantt.csv in the same folder, then in RStudio choose
# Session > Set Working Directory > To Source File Location.

library(tidyverse)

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

pal <- c("Plan" = "#75AADB", "Build" = "#F0B95A", "Test" = "#B79CFF", "Launch" = "#7FD18C")

# The dashed line marks where the project stands. For a live project, use Sys.Date()
today <- as.Date("2026-07-01")

df <- read_csv("gantt.csv", show_col_types = FALSE) |>
  mutate(phase = factor(phase, levels = names(pal)),
         # first task at the top: ggplot draws the first level at the bottom, so reverse it
         task = fct_rev(fct_inorder(task)))

milestone <- filter(df, start == end)   # a single day gets a diamond instead of a bar

p <- ggplot(df, aes(y = task, color = phase)) +
  geom_vline(xintercept = today, color = ink, linetype = "dashed", linewidth = 0.6) +
  annotate("text", x = today, y = nrow(df) + 0.75, label = "Today", color = ink,
           family = font, size = 4.2, hjust = -0.1) +
  geom_linerange(aes(xmin = start, xmax = end), linewidth = 7) +
  geom_point(data = milestone, aes(x = start), shape = 18, size = 7, show.legend = FALSE) +
  scale_color_manual(values = pal) +
  scale_x_date(date_breaks = "1 month", date_labels = "%B", expand = expansion(mult = 0.03)) +
  scale_y_discrete(expand = expansion(add = c(0.6, 1.1))) +
  labs(x = NULL, y = NULL,
       caption = "Each bar runs from a task's start to its end. The diamond is the first day of class. Sample values.") +
  theme_gallery() +
  theme(panel.grid.major.y = element_blank(), plot.caption = element_text(color = ink, hjust = 0),
        plot.caption.position = "plot")

ggsave("gantt.png", p, width = 9, height = 6, dpi = 200)
p
